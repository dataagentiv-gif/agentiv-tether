import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { settings } from "@/db/schema";
import { body, fail, ok } from "@/lib/api";
import { getSettings } from "@/lib/settings";

const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "format HH:MM");

const Schema = z
  .object({
    dailyLimit: z.number().int().min(1).max(1000),
    minDelaySec: z.number().int().min(5),
    maxDelaySec: z.number().int().max(3600),
    windowStart: HHMM,
    windowEnd: HHMM,
    typingEnabled: z.boolean(),
    timezone: z.string().refine((tz) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, "zona waktu tidak dikenal"),
  })
  .refine((v) => v.maxDelaySec >= v.minDelaySec, { message: "Jeda maks harus ≥ jeda min.", path: ["maxDelaySec"] });

const view = () => {
  // passwordHash tidak boleh keluar dari server
  const { id: _id, updatedAt: _u, passwordHash: _p, ...s } = getSettings();
  return s;
};

export async function GET() {
  return ok(view());
}

export async function PUT(req: Request) {
  const b = await body(req, Schema);
  if (b instanceof Response) return b;
  try {
    db.update(settings).set({ ...b, updatedAt: Date.now() }).where(eq(settings.id, 1)).run();
  } catch (e) {
    return fail(400, "invalid_settings", (e as Error).message);
  }
  return ok(view());
}
