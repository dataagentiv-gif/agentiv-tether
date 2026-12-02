import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { campaigns } from "@/db/schema";
import { body, fail, ok } from "@/lib/api";
import { finish } from "@/worker/loop";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const b = await body(req, z.object({ action: z.enum(["pause", "resume", "cancel"]) }));
  if (b instanceof Response) return b;
  const c = db.select().from(campaigns).where(eq(campaigns.id, id)).get();
  if (!c) return fail(404, "not_found", "Kampanye tidak ditemukan.");
  if (c.status === "completed" || c.status === "cancelled") return fail(409, "campaign_finished", "Kampanye sudah selesai.");

  if (b.action === "cancel") {
    finish(id, "cancelled");
    return ok({ status: "cancelled" });
  }
  if (b.action === "pause") {
    if (c.status === "queued") return fail(409, "campaign_queued", "Kampanye masih antre, belum bisa dijeda. Batalkan jika tidak jadi.");
    db.update(campaigns).set({ status: "paused_user" }).where(eq(campaigns.id, id)).run();
    return ok({ status: "paused_user" });
  }
  if (c.status !== "paused_user") return fail(409, "not_paused", "Kampanye tidak sedang dijeda.");
  db.update(campaigns).set({ status: "running" }).where(eq(campaigns.id, id)).run();
  return ok({ status: "running" });
}
