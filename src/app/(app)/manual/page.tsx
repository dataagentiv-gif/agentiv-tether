"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/client";
import { ERROR_TEXT, type Attachment, type DraftItem } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { ConfirmTable } from "@/components/confirm-table";
import { cn } from "@/lib/utils";

const MAX = 16 * 1024 * 1024;
const PLACEHOLDER = "08123456789 | Halo Pak Budi, mau follow-up proposal kemarin...\n0857-1111-2222 | Halo Bu Sari, ...";

type ParseRes = { items: DraftItem[]; errors: { line: number; raw: string; reason: string }[]; duplicates: string[] };

export default function ManualPage() {
  const router = useRouter();
  const [raw, setRaw] = useState("");
  const [att, setAtt] = useState<Attachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [drag, setDrag] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [result, setResult] = useState<(ParseRes & { key: number }) | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);

  async function upload(file: File) {
    if (file.size > MAX) return toast.error("Ukuran file maksimal 16 MB.");
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      setAtt(await api<Attachment>("/api/attachments", { method: "POST", body: fd }));
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Upload gagal.");
    } finally {
      setUploading(false);
    }
  }

  async function parse() {
    setParsing(true);
    try {
      const r = await api<ParseRes>("/api/parse", { method: "POST", json: { raw } });
      setResult({ ...r, key: Date.now() });
      if (r.items.length) setTimeout(() => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal memproses.");
    } finally {
      setParsing(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Kampanye manual</h1>
        <p className="text-sm text-muted-foreground">Tempel nomor dan pesan, lalu cek sekali lagi sebelum dikirim.</p>
      </div>

      <div className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
        <div>
          <textarea
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder={PLACEHOLDER}
            spellCheck={false}
            className="h-80 w-full resize-y rounded-[10px] border bg-background p-3 font-mono text-sm outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring/50"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            Satu baris satu nomor. Pisahkan nomor dan pesan dengan | . Pesan boleh lebih dari satu baris.
          </p>
        </div>

        {att ? (
          <div className="flex items-center gap-3 rounded-[10px] border bg-muted/40 p-2 text-sm">
            {att.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/attachments/${att.id}`} alt="" className="size-12 rounded-lg object-cover" />
            ) : (
              <FileText className="size-8 text-muted-foreground" />
            )}
            <span className="min-w-0 flex-1 truncate">{att.filename}</span>
            <Button variant="ghost" size="icon-sm" aria-label="Hapus lampiran" onClick={() => setAtt(null)}>
              <X />
            </Button>
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileRef.current?.click()}
            onKeyDown={(e) => e.key === "Enter" && fileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              const f = e.dataTransfer.files[0];
              if (f) upload(f);
            }}
            className={cn(
              "flex cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-dashed p-5 text-sm text-muted-foreground transition-colors hover:bg-muted/40",
              drag && "border-brand bg-brand/10",
            )}
          >
            {uploading ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />}
            {uploading ? "Mengunggah…" : "Lampiran (opsional) — klik atau seret file ke sini · maks 16 MB"}
            <input
              ref={fileRef}
              type="file"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
                e.target.value = "";
              }}
            />
          </div>
        )}

        <div className="flex justify-end">
          <Button disabled={!raw.trim() || parsing || uploading} onClick={parse} className="h-9 rounded-[10px] px-4">
            {parsing && <Loader2 className="animate-spin" />} Lanjut ke konfirmasi
          </Button>
        </div>
      </div>

      {result && result.errors.length > 0 && (
        <ul className="space-y-1 rounded-2xl border border-danger/30 bg-danger/10 p-4 text-sm text-danger">
          {result.errors.map((e, i) => (
            <li key={i}>
              Baris {e.line}: {(ERROR_TEXT[e.reason] ?? e.reason).toLowerCase()} ({e.raw})
            </li>
          ))}
        </ul>
      )}

      {result && result.items.length > 0 && (
        <div ref={tableRef} className="scroll-mt-4">
          <ConfirmTable
            key={result.key}
            source="manual"
            initial={{ items: result.items, attachment: att, duplicates: result.duplicates }}
            onCreated={(r) => router.push("/campaigns/" + r.id)}
            onCancel={() => setResult(null)}
          />
        </div>
      )}
    </div>
  );
}
