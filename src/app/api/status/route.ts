import { inArray, asc } from "drizzle-orm";
import { db } from "@/db/client";
import { campaigns, ACTIVE_STATUSES } from "@/db/schema";
import { ok } from "@/lib/api";
import { getSettings, sentToday, isInWindow } from "@/lib/settings";
import { sessionStatus } from "@/waha/client";
import { isDefaultPassword } from "@/lib/password";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = getSettings();
  const w = await sessionStatus();
  const active = db
    .select({ id: campaigns.id, name: campaigns.name, status: campaigns.status, total: campaigns.total, nextSendAt: campaigns.nextSendAt })
    .from(campaigns)
    .where(inArray(campaigns.status, ACTIVE_STATUSES))
    .orderBy(asc(campaigns.id))
    .get();
  return ok({
    waha: w.status,
    me: w.me,
    quota: { used: sentToday(s), limit: s.dailyLimit },
    window: { open: isInWindow(Date.now(), s), start: s.windowStart, end: s.windowEnd, timezone: s.timezone },
    activeCampaignId: active?.id ?? null,
    activeCampaign: active ?? null,
    defaultPassword: isDefaultPassword(),
  });
}
