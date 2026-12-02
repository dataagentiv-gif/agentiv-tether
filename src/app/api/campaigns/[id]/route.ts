import { asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { agentSessions, attachments, campaignItems, campaigns, ACTIVE_STATUSES } from "@/db/schema";
import { fail, ok } from "@/lib/api";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  const id = Number((await params).id);
  const c = db.select().from(campaigns).where(eq(campaigns.id, id)).get();
  if (!c) return fail(404, "not_found", "Kampanye tidak ditemukan.");
  const items = db.select().from(campaignItems).where(eq(campaignItems.campaignId, id)).orderBy(asc(campaignItems.position)).all();
  const attachment = c.attachmentId
    ? db.select({ id: attachments.id, filename: attachments.filename, kind: attachments.kind, mime: attachments.mime, size: attachments.size }).from(attachments).where(eq(attachments.id, c.attachmentId)).get()
    : null;
  const counts = { pending: 0, sending: 0, sent: 0, delivered: 0, failed: 0, cancelled: 0 };
  for (const it of items) counts[it.status]++;
  return ok({ ...c, attachment, counts, items });
}

export async function DELETE(_: Request, { params }: Ctx) {
  const id = Number((await params).id);
  const c = db.select().from(campaigns).where(eq(campaigns.id, id)).get();
  if (!c) return fail(404, "not_found", "Kampanye tidak ditemukan.");
  if ((ACTIVE_STATUSES as string[]).includes(c.status)) return fail(409, "campaign_active", "Batalkan dulu kampanye ini sebelum menghapus.");
  db.transaction((tx) => {
    tx.update(agentSessions).set({ campaignId: null }).where(eq(agentSessions.campaignId, id)).run();
    tx.delete(campaigns).where(eq(campaigns.id, id)).run();
  });
  return ok({ ok: true });
}
