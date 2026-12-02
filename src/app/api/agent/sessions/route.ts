import { z } from "zod";
import { desc } from "drizzle-orm";
import { ulid } from "ulid";
import { db } from "@/db/client";
import { agentSessions } from "@/db/schema";
import { body, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok(
    db
      .select({ id: agentSessions.id, title: agentSessions.title, status: agentSessions.status, updatedAt: agentSessions.updatedAt })
      .from(agentSessions)
      .orderBy(desc(agentSessions.updatedAt))
      .limit(100)
      .all(),
  );
}

export async function POST(req: Request) {
  const b = await body(req, z.object({ providerId: z.number().int().nullish(), modelId: z.number().int().nullish() }));
  if (b instanceof Response) return b;
  const id = `ses_${ulid()}`;
  db.insert(agentSessions).values({ id, providerId: b.providerId ?? null, modelId: b.modelId ?? null }).run();
  return ok({ id, status: "active" });
}
