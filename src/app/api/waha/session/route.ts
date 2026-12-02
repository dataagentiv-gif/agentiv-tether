import { z } from "zod";
import { body, fail, ok } from "@/lib/api";
import * as waha from "@/waha/client";

export async function POST(req: Request) {
  const b = await body(req, z.object({ action: z.enum(["start", "logout", "restart"]) }));
  if (b instanceof Response) return b;
  try {
    await waha[b.action]();
    return ok(await waha.sessionStatus());
  } catch (e) {
    return fail(502, "waha_error", `WAHA menolak perintah: ${(e as Error).message}`);
  }
}
