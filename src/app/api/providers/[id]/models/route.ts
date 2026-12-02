import { z } from "zod";
import { db } from "@/db/client";
import { models } from "@/db/schema";
import { body, fail, ok } from "@/lib/api";
import { providerView } from "@/lib/providers";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const b = await body(req, z.object({ modelId: z.string().trim().min(1).max(200) }));
  if (b instanceof Response) return b;
  if (!providerView(id)) return fail(404, "not_found", "Provider tidak ditemukan.");
  const row = db.insert(models).values({ providerId: id, modelId: b.modelId, source: "manual" }).onConflictDoNothing().returning().get();
  if (!row) return fail(409, "duplicate_model", "Model ini sudah ada.");
  return ok({ id: row.id, modelId: row.modelId, source: row.source });
}
