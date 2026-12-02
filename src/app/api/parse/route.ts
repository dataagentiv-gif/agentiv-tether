import { z } from "zod";
import { body, ok } from "@/lib/api";
import { parseManual } from "@/lib/phone";

export async function POST(req: Request) {
  const b = await body(req, z.object({ raw: z.string().max(500_000) }));
  if (b instanceof Response) return b;
  return ok(parseManual(b.raw));
}
