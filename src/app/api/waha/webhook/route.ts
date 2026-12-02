import crypto from "node:crypto";
import { eq, like, or } from "drizzle-orm";
import { db } from "@/db/client";
import { campaignItems } from "@/db/schema";
import { fail, ok } from "@/lib/api";

// docs/architecture.md §7.3
export async function POST(req: Request) {
  const raw = await req.text();
  const key = process.env.WAHA_HOOK_HMAC_KEY ?? "";
  const expected = crypto.createHmac("sha512", key).update(raw).digest("hex");
  const got = req.headers.get("x-webhook-hmac") ?? "";
  if (!key || got.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected))) {
    return fail(401, "invalid_hmac", "Signature webhook tidak valid.");
  }

  const evt = JSON.parse(raw) as { event?: string; payload?: { id?: string; ack?: number } };
  if (evt.event !== "message.ack" || !evt.payload?.id || typeof evt.payload.ack !== "number") return ok({ ok: true });
  const { id, ack } = evt.payload;
  if (ack !== -1 && ack < 2) return ok({ ok: true });

  // ID ack bisa memakai chat @lid ("true_<lid>@lid_<key>") walau saat kirim kita dapat "true_<nomor>@c.us_<key>".
  // <key> (bagian setelah "_" terakhir) sama di kedua format, jadi cocokkan lewat key.
  const msgKey = id.split("_").pop()!;
  const item = db
    .select({ id: campaignItems.id, status: campaignItems.status })
    .from(campaignItems)
    .where(or(eq(campaignItems.wahaMessageId, id), like(campaignItems.wahaMessageId, `%${msgKey}`)))
    .get();
  if (!item) {
    console.warn("[webhook] ack untuk pesan tak dikenal:", id);
    return ok({ ok: true });
  }
  if (item.status === "delivered") return ok({ ok: true }); // jangan turunkan status

  db.update(campaignItems)
    .set(ack === -1 ? { status: "failed", error: "ack_error" } : { status: "delivered", deliveredAt: Date.now() })
    .where(eq(campaignItems.id, item.id))
    .run();
  return ok({ ok: true });
}
