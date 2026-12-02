import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { providers } from "@/db/schema";
import { body, fail, ok } from "@/lib/api";
import { encrypt, keyHint } from "@/lib/crypto";
import { providerView } from "@/lib/providers";

type Ctx = { params: Promise<{ id: string }> };

const Patch = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  baseUrl: z.string().trim().url().transform((u) => u.replace(/\/+$/, "")).optional(),
  apiKey: z.string().trim().optional(), // kosong = tidak diubah
});

export async function PUT(req: Request, { params }: Ctx) {
  const id = Number((await params).id);
  const b = await body(req, Patch);
  if (b instanceof Response) return b;
  if (!providerView(id)) return fail(404, "not_found", "Provider tidak ditemukan.");
  const set: Partial<typeof providers.$inferInsert> = {};
  if (b.name) set.name = b.name;
  if (b.baseUrl) set.baseUrl = b.baseUrl;
  if (b.apiKey) Object.assign(set, { apiKeyEnc: encrypt(b.apiKey), apiKeyHint: keyHint(b.apiKey) });
  if (Object.keys(set).length) {
    try {
      db.update(providers).set(set).where(eq(providers.id, id)).run();
    } catch (e) {
      if (String(e).includes("UNIQUE")) return fail(409, "duplicate_name", "Nama provider sudah dipakai.");
      throw e;
    }
  }
  return ok(providerView(id));
}

export async function DELETE(_: Request, { params }: Ctx) {
  const id = Number((await params).id);
  db.delete(providers).where(eq(providers.id, id)).run();
  return ok({ ok: true });
}
