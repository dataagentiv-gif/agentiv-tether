import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail } from "@/lib/api";
import { COOKIE, MAX_AGE, signSession } from "@/lib/auth";

// ponytail: rate limit in-memory, hilang saat restart; cukup untuk single-user
const attempts = new Map<string, number[]>();
const WINDOW = 15 * 60_000;

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const recent = (attempts.get(ip) ?? []).filter((t) => Date.now() - t < WINDOW);
  if (recent.length >= 5) return fail(429, "too_many_attempts", "Terlalu banyak percobaan, coba lagi 15 menit lagi.");

  const b = await body(req, z.object({ password: z.string() }));
  if (b instanceof Response) return b;

  const a = Buffer.from(b.password);
  const e = Buffer.from(process.env.APP_PASSWORD ?? "");
  if (!e.length || a.length !== e.length || !crypto.timingSafeEqual(a, e)) {
    attempts.set(ip, [...recent, Date.now()]);
    return fail(401, "invalid_password", "Password salah.");
  }
  attempts.delete(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await signSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: req.headers.get("x-forwarded-proto") === "https" || new URL(req.url).protocol === "https:",
    maxAge: MAX_AGE,
    path: "/",
  });
  return res;
}
