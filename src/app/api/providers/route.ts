import { z } from "zod";
import { db } from "@/db/client";
import { providers } from "@/db/schema";
import { body, fail, ok } from "@/lib/api";
import { encrypt, keyHint } from "@/lib/crypto";
import { listProviders, providerView } from "@/lib/providers";

export const dynamic = "force-dynamic";

const ProviderSchema = z.object({
  name: z.string().trim().min(1).max(60),
  baseUrl: z.string().trim().url().transform((u) => u.replace(/\/+$/, "")),
  apiKey: z.string().trim().min(1),
});

export async function GET() {
  return ok(listProviders());
}

export async function POST(req: Request) {
  const b = await body(req, ProviderSchema);
  if (b instanceof Response) return b;
  try {
    const row = db
      .insert(providers)
      .values({ name: b.name, baseUrl: b.baseUrl, apiKeyEnc: encrypt(b.apiKey), apiKeyHint: keyHint(b.apiKey) })
      .returning({ id: providers.id })
      .get();
    return ok(providerView(row.id));
  } catch (e) {
    if (String(e).includes("UNIQUE")) return fail(409, "duplicate_name", "Nama provider sudah dipakai.");
    throw e;
  }
}
