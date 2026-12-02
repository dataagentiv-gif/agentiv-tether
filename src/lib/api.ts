import { NextResponse } from "next/server";
import type { ZodType } from "zod";

/** Error API standar: {"error":"<kode>","message":"<kalimat untuk user>"} */
export function fail(status: number, error: string, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, message, ...extra }, { status });
}

export const ok = <T>(data: T) => NextResponse.json(data);

/** Parse body JSON dengan zod; kembalikan data atau Response 400. */
export async function body<T>(req: Request, schema: ZodType<T>): Promise<T | Response> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return fail(400, "invalid_json", "Format data tidak valid.");
  }
  const r = schema.safeParse(raw);
  if (!r.success) return fail(400, "invalid_body", r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  return r.data;
}
