import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { models } from "@/db/schema";
import { ok } from "@/lib/api";

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  db.delete(models).where(eq(models.id, Number((await params).id))).run();
  return ok({ ok: true });
}
