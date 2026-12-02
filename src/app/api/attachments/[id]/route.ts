import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, DATA_DIR } from "@/db/client";
import { attachments } from "@/db/schema";
import { fail } from "@/lib/api";

/** Preview/unduh lampiran (dipakai thumbnail di Layar Konfirmasi). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = db.select().from(attachments).where(eq(attachments.id, id)).get();
  const p = a && path.join(DATA_DIR, a.path);
  if (!a || !p || !fs.existsSync(p)) return fail(404, "not_found", "Lampiran tidak ditemukan.");
  return new Response(fs.readFileSync(p), {
    headers: {
      "Content-Type": a.mime,
      "Content-Disposition": `inline; filename="${encodeURIComponent(a.filename)}"`,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
