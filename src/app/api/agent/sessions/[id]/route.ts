import { z } from "zod";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { agentMessages, agentSessions, attachments, campaigns, models } from "@/db/schema";
import { body, fail, ok } from "@/lib/api";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  const { id } = await params;
  const s = db.select().from(agentSessions).where(eq(agentSessions.id, id)).get();
  if (!s) return fail(404, "not_found", "Sesi tidak ditemukan.");
  const atts = new Map(
    db.select({ id: attachments.id, filename: attachments.filename, kind: attachments.kind, mime: attachments.mime, size: attachments.size }).from(attachments).where(eq(attachments.agentSessionId, id)).all().map((a) => [a.id, a]),
  );
  // Pesan untuk UI: tool result tidak ditampilkan; assistant kosong (hanya tool call) dilewati.
  const messages = db
    .select()
    .from(agentMessages)
    .where(eq(agentMessages.sessionId, id))
    .orderBy(asc(agentMessages.id))
    .all()
    .filter((m) => m.role !== "tool" && !(m.role === "assistant" && !m.content))
    .map((m) => ({
      id: m.id,
      role: m.role,
      content: m.role === "report" ? JSON.parse(m.content) : m.content,
      attachment: m.attachmentId ? atts.get(m.attachmentId) ?? null : null,
      createdAt: m.createdAt,
    }));
  const draft = s.draftJson ? JSON.parse(s.draftJson) : null;
  if (draft?.attachmentId) draft.attachment = atts.get(draft.attachmentId) ?? null;
  const campaign = s.campaignId
    ? db.select({ id: campaigns.id, name: campaigns.name, status: campaigns.status, total: campaigns.total }).from(campaigns).where(eq(campaigns.id, s.campaignId)).get() ?? null
    : null;
  const { draftJson: _d, ...session } = s;
  return ok({ ...session, messages, draft, campaign });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  const b = await body(req, z.object({ providerId: z.number().int(), modelId: z.number().int() }));
  if (b instanceof Response) return b;
  const s = db.select().from(agentSessions).where(eq(agentSessions.id, id)).get();
  if (!s) return fail(404, "not_found", "Sesi tidak ditemukan.");
  if (s.status !== "active") return fail(409, "session_locked", "Sesi sudah terkunci.");
  const m = db.select().from(models).where(eq(models.id, b.modelId)).get();
  if (!m || m.providerId !== b.providerId) return fail(422, "invalid_model", "Model tidak cocok dengan provider.");
  db.update(agentSessions).set({ providerId: b.providerId, modelId: b.modelId, updatedAt: Date.now() }).where(eq(agentSessions.id, id)).run();
  return ok({ ok: true });
}

export async function DELETE(_: Request, { params }: Ctx) {
  const { id } = await params;
  const s = db.select().from(agentSessions).where(eq(agentSessions.id, id)).get();
  if (!s) return fail(404, "not_found", "Sesi tidak ditemukan.");
  if (s.status === "running") return fail(409, "session_running", "Sesi ini sedang mengirim kampanye. Batalkan kampanyenya dulu.");
  db.transaction((tx) => {
    tx.update(campaigns).set({ agentSessionId: null }).where(eq(campaigns.agentSessionId, id)).run();
    tx.update(attachments).set({ agentSessionId: null }).where(eq(attachments.agentSessionId, id)).run();
    tx.delete(agentSessions).where(eq(agentSessions.id, id)).run();
  });
  return ok({ ok: true });
}
