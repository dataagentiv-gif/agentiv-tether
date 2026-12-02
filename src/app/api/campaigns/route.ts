import { z } from "zod";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { agentSessions, attachments, campaignItems, campaigns, CAMPAIGN_STATUS } from "@/db/schema";
import { body, fail, ok } from "@/lib/api";
import { cleanItems } from "@/lib/phone";
import { estimate } from "@/lib/estimate";
import { getSettings, quotaLeft } from "@/lib/settings";

const CreateSchema = z.object({
  source: z.enum(["manual", "agent"]),
  agentSessionId: z.string().optional(),
  name: z.string().max(120).optional(),
  attachmentId: z.string().nullish(),
  items: z.array(z.object({ phone: z.string(), message: z.string().max(4000) })).min(1).max(1000),
});

function defaultName(now = new Date()) {
  const f = new Intl.DateTimeFormat("id-ID", { timeZone: getSettings().timezone, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return `Kampanye ${f.format(now)}`;
}

export async function POST(req: Request) {
  const b = await body(req, CreateSchema);
  if (b instanceof Response) return b;

  const { items, invalid } = cleanItems(b.items);
  if (invalid.length) return fail(422, "invalid_items", "Ada nomor atau pesan yang tidak valid.", { invalid });

  if (b.attachmentId && !db.select().from(attachments).where(eq(attachments.id, b.attachmentId)).get()) {
    return fail(422, "attachment_not_found", "Lampiran tidak ditemukan. Upload ulang.");
  }
  if (b.source === "agent") {
    const s = b.agentSessionId && db.select().from(agentSessions).where(eq(agentSessions.id, b.agentSessionId)).get();
    if (!s) return fail(422, "session_not_found", "Sesi agent tidak ditemukan.");
    if (s.status !== "active") return fail(409, "session_locked", "Sesi ini sudah punya kampanye.");
  }

  const id = db.transaction((tx) => {
    const c = tx
      .insert(campaigns)
      .values({
        name: b.name?.trim() || defaultName(),
        source: b.source,
        agentSessionId: b.source === "agent" ? b.agentSessionId! : null,
        attachmentId: b.attachmentId ?? null,
        total: items.length,
      })
      .returning({ id: campaigns.id })
      .get();
    tx.insert(campaignItems).values(items.map((it, position) => ({ campaignId: c.id, position, ...it }))).run();
    if (b.source === "agent") {
      tx.update(agentSessions).set({ status: "running", campaignId: c.id, updatedAt: Date.now() }).where(eq(agentSessions.id, b.agentSessionId!)).run();
    }
    return c.id;
  });

  const s = getSettings();
  return ok({ id, status: "queued", total: items.length, estimate: estimate(items.length, s, quotaLeft(s)) });
}

export async function GET(req: Request) {
  const status = new URL(req.url).searchParams.get("status");
  const filter = status === "active"
    ? inArray(campaigns.status, ["queued", "running", "paused_user", "paused_quota", "paused_window", "paused_waha"])
    : status === "done"
      ? inArray(campaigns.status, ["completed", "cancelled"])
      : (CAMPAIGN_STATUS as readonly string[]).includes(status ?? "")
        ? eq(campaigns.status, status as (typeof CAMPAIGN_STATUS)[number])
        : undefined;

  const rows = db
    .select({
      id: campaigns.id,
      name: campaigns.name,
      source: campaigns.source,
      status: campaigns.status,
      total: campaigns.total,
      createdAt: campaigns.createdAt,
      finishedAt: campaigns.finishedAt,
      agentSessionId: campaigns.agentSessionId,
      delivered: sql<number>`sum(${campaignItems.status} = 'delivered')`,
      sent: sql<number>`sum(${campaignItems.status} = 'sent')`,
      failed: sql<number>`sum(${campaignItems.status} = 'failed')`,
      pending: sql<number>`sum(${campaignItems.status} IN ('pending','sending'))`,
      cancelled: sql<number>`sum(${campaignItems.status} = 'cancelled')`,
    })
    .from(campaigns)
    .leftJoin(campaignItems, eq(campaignItems.campaignId, campaigns.id))
    .where(filter ? and(filter) : undefined)
    .groupBy(campaigns.id)
    .orderBy(desc(campaigns.id))
    .limit(200)
    .all();

  return ok(
    rows.map(({ delivered, sent, failed, pending, cancelled, ...r }) => ({
      ...r,
      counts: { delivered: delivered ?? 0, sent: sent ?? 0, failed: failed ?? 0, pending: pending ?? 0, cancelled: cancelled ?? 0 },
    })),
  );
}
