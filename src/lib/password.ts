import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { settings } from "@/db/schema";

export const DEFAULT_PASSWORD = "123456";

const stored = () => db.select({ h: settings.passwordHash }).from(settings).where(eq(settings.id, 1)).get()?.h ?? null;

/** Password awal bila belum pernah diganti dari Settings. */
const initial = () => process.env.APP_PASSWORD || DEFAULT_PASSWORD;

/** Format hash: "scrypt$<salt hex>$<hash hex>" */
export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${crypto.scryptSync(pw, salt, 64).toString("hex")}`;
}

function safeEqual(a: Buffer, b: Buffer) {
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function checkPassword(pw: string) {
  const h = stored();
  if (!h) return safeEqual(Buffer.from(pw), Buffer.from(initial()));
  const [, salt, hash] = h.split("$");
  return safeEqual(crypto.scryptSync(pw, Buffer.from(salt, "hex"), 64), Buffer.from(hash, "hex"));
}

export function setPassword(pw: string) {
  db.update(settings).set({ passwordHash: hashPassword(pw), updatedAt: Date.now() }).where(eq(settings.id, 1)).run();
}

/** True selama login masih memakai "123456" bawaan. */
export const isDefaultPassword = () => !stored() && initial() === DEFAULT_PASSWORD;
