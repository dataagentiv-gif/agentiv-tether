import { db } from "@/db/client";
import { settings, campaignItems } from "@/db/schema";
import { eq, gte, count } from "drizzle-orm";
import { startOfLocalDay, isInWindow } from "@/worker/gates";

export type Settings = typeof settings.$inferSelect;

export function getSettings(): Settings {
  return db.select().from(settings).where(eq(settings.id, 1)).get()!;
}

export function sentToday(s: Settings, now = Date.now()) {
  return db.select({ n: count() }).from(campaignItems).where(gte(campaignItems.sentAt, startOfLocalDay(now, s.timezone))).get()!.n;
}

export function quotaLeft(s: Settings, now = Date.now()) {
  return s.dailyLimit - sentToday(s, now);
}

export { isInWindow };
