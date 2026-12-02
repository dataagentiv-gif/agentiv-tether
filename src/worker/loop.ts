// docs/architecture.md §10 — worker kirim, durable di SQLite.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, DATA_DIR } from "@/db/client";
import { agentMessages, agentSessions, attachments, campaignItems, campaigns, type CampaignStatus } from "@/db/schema";
import { getSettings, quotaLeft } from "@/lib/settings";
import { isInWindow, typingMs } from "./gates";
import * as waha from "@/waha/client";

const TICK_MS = 5_000;
type Campaign = typeof campaigns.$inferSelect;

const g = globalThis as unknown as { __tetherWorker?: boolean };

export function startWorker() {
  if (g.__tetherWorker) return;
  g.__tetherWorker = true;
  db.update(campaignItems).set({ status: "failed", error: "interrupted" }).where(eq(campaignItems.status, "sending")).run();
  const loop = async () => {
    try {
      await tick();
    } catch (e) {
      console.error("[worker] tick error:", (e as Error).message);
    }
    setTimeout(loop, TICK_MS);
  };
  setTimeout(loop, 1_000);
  console.log("[worker] started");
}

const setStatus = (c: Campaign, status: CampaignStatus) => {
  if (c.status !== status) db.update(campaigns).set({ status }).where(eq(campaigns.id, c.id)).run();
  c.status = status;
};

export async function tick(now = Date.now()) {
  let c = db
    .select()
    .from(campaigns)
    .where(inArray(campaigns.status, ["running", "paused_user", "paused_quota", "paused_window", "paused_waha"]))
    .orderBy(asc(campaigns.id))
    .get();
  if (!c) {
    c = db.select().from(campaigns).where(eq(campaigns.status, "queued")).orderBy(asc(campaigns.id)).get();
    if (!c) return;
    // jeda tetap berlaku antar kampanye: warisi jadwal kirim terakhir
    const last = db.select({ t: sql<number | null>`max(${campaigns.nextSendAt})` }).from(campaigns).get()?.t ?? null;
    db.update(campaigns).set({ status: "running", startedAt: now, nextSendAt: last }).where(eq(campaigns.id, c.id)).run();
    c.status = "running";
    c.nextSendAt = last;
  }
  if (c.status === "paused_user") return;

  const item = db
    .select()
    .from(campaignItems)
    .where(and(eq(campaignItems.campaignId, c.id), eq(campaignItems.status, "pending")))
    .orderBy(asc(campaignItems.position))
    .get();
  if (!item) return finish(c.id, "completed"); // cek sebelum gate: jangan nyangkut di paused_* kalau sudah habis

  const s = getSettings();
  const { status } = await waha.sessionStatus();
  if (status !== "WORKING") return setStatus(c, "paused_waha");
  if (!isInWindow(now, s)) return setStatus(c, "paused_window");
  if (quotaLeft(s, now) <= 0) return setStatus(c, "paused_quota");
  setStatus(c, "running");
  if (c.nextSendAt && now < c.nextSendAt) return;

  db.update(campaignItems).set({ status: "sending" }).where(eq(campaignItems.id, item.id)).run();

  const failItem = (error: string, detail?: string) =>
    db.update(campaignItems).set({ status: "failed", error, errorDetail: detail?.slice(0, 500) ?? null }).where(eq(campaignItems.id, item.id)).run();

  try {
    if (!(await waha.checkExists(item.phone))) {
      failItem("not_on_whatsapp"); // tanpa jeda, tanpa kuota
      return;
    }
  } catch (e) {
    const err = e as waha.WahaError;
    if (err.code === "timeout") {
      // kemungkinan WAHA sedang sibuk/putus: kembalikan ke pending, coba lagi tick berikutnya
      db.update(campaignItems).set({ status: "pending" }).where(eq(campaignItems.id, item.id)).run();
      return;
    }
    failItem("waha_error", err.message); // WAHA menolak nomor ini: jangan loop selamanya
    return;
  }

  let file: (waha.SendFile & { kind: "image" | "file" }) | undefined;
  if (c.attachmentId) {
    const a = db.select().from(attachments).where(eq(attachments.id, c.attachmentId)).get();
    const p = a && path.join(DATA_DIR, a.path);
    if (!a || !p || !fs.existsSync(p)) {
      failItem("attachment_missing");
      return scheduleNext(c.id, s.minDelaySec, s.maxDelaySec);
    }
    file = { kind: a.kind, mimetype: a.mime, filename: a.filename, data: fs.readFileSync(p).toString("base64") };
  }

  if (s.typingEnabled) {
    await waha.typing(item.phone, true);
    await new Promise((r) => setTimeout(r, typingMs(item.message)));
    await waha.typing(item.phone, false);
  }

  try {
    const id = await waha.send(item.phone, item.message, file);
    // ack bisa datang lebih dulu dari baris ini; jangan turunkan status delivered
    db.update(campaignItems)
      .set({ status: sql`CASE WHEN ${campaignItems.status} = 'delivered' THEN 'delivered' ELSE 'sent' END`, sentAt: Date.now(), wahaMessageId: id })
      .where(eq(campaignItems.id, item.id))
      .run();
  } catch (e) {
    const err = e as waha.WahaError;
    failItem(err.code ?? "waha_error", err.message);
  }
  scheduleNext(c.id, s.minDelaySec, s.maxDelaySec);
}

function scheduleNext(campaignId: number, min: number, max: number) {
  const next = Date.now() + crypto.randomInt(min, max + 1) * 1000;
  db.update(campaigns).set({ nextSendAt: next }).where(eq(campaigns.id, campaignId)).run();
}

/** Tutup kampanye + kirim laporan ke sesi agent (dipakai juga oleh aksi cancel). */
export function finish(campaignId: number, status: "completed" | "cancelled") {
  const now = Date.now();
  db.transaction((tx) => {
    if (status === "cancelled") {
      tx.update(campaignItems)
        .set({ status: "cancelled" })
        .where(and(eq(campaignItems.campaignId, campaignId), eq(campaignItems.status, "pending")))
        .run();
    }
    tx.update(campaigns).set({ status, finishedAt: now }).where(eq(campaigns.id, campaignId)).run();
    const c = tx.select().from(campaigns).where(eq(campaigns.id, campaignId)).get()!;
    if (!c.agentSessionId) return;
    tx.insert(agentMessages).values({ sessionId: c.agentSessionId, role: "report", content: JSON.stringify(buildReport(c, tx)) }).run();
    tx.update(agentSessions).set({ status: "closed", updatedAt: now }).where(eq(agentSessions.id, c.agentSessionId)).run();
  });
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function buildReport(c: Campaign, tx: Tx | typeof db = db) {
  const items = tx.select().from(campaignItems).where(eq(campaignItems.campaignId, c.id)).all();
  const counts = { delivered: 0, sent: 0, failed: 0, cancelled: 0 };
  for (const it of items) if (it.status in counts) counts[it.status as keyof typeof counts]++;
  return {
    campaignId: c.id,
    status: c.status,
    total: c.total,
    counts,
    failed: items.filter((i) => i.status === "failed").map((i) => ({ phone: i.phone, error: i.error })),
    startedAt: c.startedAt,
    finishedAt: c.finishedAt,
  };
}
