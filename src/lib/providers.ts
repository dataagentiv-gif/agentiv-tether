import OpenAI from "openai";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { models, providers } from "@/db/schema";
import { decrypt } from "./crypto";

/** Bentuk provider yang aman dikirim ke client (tanpa API key). */
export function listProviders() {
  const ps = db.select().from(providers).orderBy(asc(providers.id)).all();
  const ms = db.select().from(models).orderBy(asc(models.modelId)).all();
  return ps.map(({ apiKeyEnc: _k, ...p }) => ({
    ...p,
    models: ms.filter((m) => m.providerId === p.id).map(({ id, modelId, source }) => ({ id, modelId, source })),
  }));
}

export function providerView(id: number) {
  return listProviders().find((p) => p.id === id) ?? null;
}

export function clientFor(providerId: number) {
  const p = db.select().from(providers).where(eq(providers.id, providerId)).get();
  if (!p) return null;
  return new OpenAI({ baseURL: p.baseUrl, apiKey: decrypt(p.apiKeyEnc), timeout: 60_000, maxRetries: 1 });
}
