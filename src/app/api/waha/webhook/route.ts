import crypto from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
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
  if (evt.event === "message.ack" && evt.payload?.id) {
    const { id, ack } = evt.payload;
    if (ack === -1) {
      db.update(campaignItems)
        .set({ status: "failed", error: "ack_error" })
        .where(and(eq(campaignItems.wahaMessageId, id), ne(campaignItems.status, "delivered")))
        .run();
    } else if (typeof ack === "number" && ack >= 2) {
      db.update(campaignItems)
        .set({ status: "delivered", deliveredAt: Date.now() })
        .where(and(eq(campaignItems.wahaMessageId, id), ne(campaignItems.status, "delivered")))
        .run();
    }
  }
  return ok({ ok: true });
}
