import { z } from "zod";
import { body, fail, ok } from "@/lib/api";
import { checkPassword, setPassword, DEFAULT_PASSWORD } from "@/lib/password";

const Schema = z.object({
  current: z.string(),
  next: z.string().min(6, "Password baru minimal 6 karakter.").max(200),
});

export async function PUT(req: Request) {
  const b = await body(req, Schema);
  if (b instanceof Response) return b;
  if (!checkPassword(b.current)) return fail(403, "wrong_password", "Password lama salah.");
  if (b.next === DEFAULT_PASSWORD) return fail(422, "weak_password", "Jangan pakai password bawaan 123456.");
  setPassword(b.next);
  // ponytail: cookie login lain tetap berlaku sampai kedaluwarsa (single-user); rotasi APP_SECRET untuk memaksa logout semua
  return ok({ ok: true });
}
