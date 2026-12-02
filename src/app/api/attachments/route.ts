import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { ulid } from "ulid";
import { db, DATA_DIR } from "@/db/client";
import { attachments } from "@/db/schema";
import { fail, ok } from "@/lib/api";

const MAX = 16 * 1024 * 1024;
const IMAGE = ["image/jpeg", "image/png", "image/webp"];

// docs/architecture.md §11
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return fail(400, "no_file", "Tidak ada file yang diupload.");
  if (file.size > MAX) return fail(413, "too_large", "Ukuran file maksimal 16 MB.");
  if (file.type.startsWith("video/") || file.type.startsWith("audio/")) {
    return fail(415, "unsupported_type", "Video dan audio belum didukung. Kirim gambar atau dokumen.");
  }

  const id = `att_${ulid()}`;
  const sessionId = form?.get("agentSessionId");
  let buf: Buffer = Buffer.from(await file.arrayBuffer());
  let mime = file.type || "application/octet-stream";
  let filename = file.name || "lampiran";
  const kind = IMAGE.includes(mime) ? "image" : "file";

  if (kind === "image") {
    try {
      buf = await sharp(buf).rotate().flatten({ background: "#ffffff" }).jpeg({ quality: 85 }).toBuffer();
    } catch {
      return fail(415, "invalid_image", "Gambar tidak bisa dibaca.");
    }
    mime = "image/jpeg";
    filename = filename.replace(/\.[^.]+$/, "") + ".jpg";
  }

  const ext = path.extname(filename) || "";
  const rel = path.posix.join("uploads", id + ext);
  fs.writeFileSync(path.join(DATA_DIR, rel), buf);

  const row = {
    id,
    filename,
    mime,
    kind,
    size: buf.length,
    path: rel,
    agentSessionId: typeof sessionId === "string" && sessionId ? sessionId : null,
  } as const;
  db.insert(attachments).values(row).run();
  return ok({ id, filename, mime, kind, size: row.size });
}
