import { db } from "@/db/client";
import { models } from "@/db/schema";
import { fail, ok } from "@/lib/api";
import { clientFor, providerView } from "@/lib/providers";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const client = clientFor(id);
  if (!client) return fail(404, "not_found", "Provider tidak ditemukan.");
  let ids: string[];
  try {
    const list = await client.models.list();
    ids = list.data.map((m) => m.id);
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 401) return fail(502, "invalid_api_key", "API key ditolak provider. Cek ulang API key.");
    return fail(502, "models_endpoint_unavailable", "Provider ini tidak menyediakan daftar model. Tambahkan model manual.");
  }
  const before = providerView(id)!.models.length;
  if (ids.length) {
    db.insert(models).values(ids.map((modelId) => ({ providerId: id, modelId, source: "sync" as const }))).onConflictDoNothing().run();
  }
  const p = providerView(id)!;
  return ok({ added: p.models.length - before, models: p.models });
}
