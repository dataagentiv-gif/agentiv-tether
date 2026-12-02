"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Loader2, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError, fmtDuration } from "@/lib/client";
import { estimate } from "@/lib/estimate";
import type { Attachment, DraftItem, Settings, Status } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

export type ConfirmTableProps = {
  initial: { name?: string; items: DraftItem[]; attachment?: Attachment | null; invalid?: { phone: string; reason: string }[]; duplicates?: string[] };
  source: "manual" | "agent";
  agentSessionId?: string;
  compact?: boolean;
  disabled?: boolean;
  onCreated: (res: { id: number; status: string; total: number }) => void;
  onCancel?: () => void;
};

const fmtSize = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }).replace(".", ":");

function MessageCell({ value, disabled, onSave }: { value: string; disabled?: boolean; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const grow = () => {
    const el = ref.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + "px";
    }
  };
  useEffect(() => {
    if (editing) {
      ref.current?.focus();
      grow();
    }
  }, [editing]);

  if (!editing)
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setEditing(true)}
        className="w-full cursor-text rounded-lg px-2 py-1 text-left text-sm whitespace-pre-wrap hover:bg-muted disabled:cursor-default disabled:hover:bg-transparent"
      >
        {value || <span className="text-muted-foreground">(kosong)</span>}
      </button>
    );
  return (
    <div>
      <textarea
        ref={ref}
        defaultValue={value}
        onInput={grow}
        onBlur={(e) => {
          onSave(e.target.value);
          setEditing(false);
        }}
        maxLength={4000}
        className="w-full resize-none rounded-lg border bg-background px-2 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      />
      <div className="text-right font-mono text-[11px] tabular-nums text-muted-foreground">{ref.current?.value.length ?? value.length}/4000</div>
    </div>
  );
}

export function ConfirmTable({ initial, source, agentSessionId, compact, disabled, onCreated, onCancel }: ConfirmTableProps) {
  const [name, setName] = useState(initial.name ?? "");
  const [items, setItems] = useState(initial.items);
  const [attachment, setAttachment] = useState(initial.attachment ?? null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Settings>("/api/settings").then(setSettings).catch(() => {});
    api<Status>("/api/status").then(setStatus).catch(() => {});
  }, []);

  const invalid = initial.invalid ?? [];
  const dupCount = initial.duplicates?.length ?? 0;
  const n = items.length;

  let summary = `${n} nomor`;
  if (settings && status) {
    const est = estimate(n, settings, Math.max(0, status.quota.limit - status.quota.used));
    summary +=
      est.days <= 1 && est.finishAt
        ? ` · ±${fmtDuration(est.seconds)} · selesai hari ini ±${hhmm(est.finishAt)}`
        : ` · ${est.days} hari (kuota ${settings.dailyLimit}/hari)`;
  }

  async function submit() {
    setBusy(true);
    try {
      const res = await api<{ id: number; status: string; total: number }>("/api/campaigns", {
        method: "POST",
        json: { source, agentSessionId, name: name.trim() || undefined, attachmentId: attachment?.id ?? null, items },
      });
      setConfirmOpen(false);
      toast.success("Kampanye dibuat");
      onCreated(res);
    } catch (e) {
      setConfirmOpen(false);
      if (e instanceof ApiError) {
        const inv = (e.data?.invalid as { phone?: string }[] | undefined)?.map((i) => i.phone).filter(Boolean);
        toast.error(e.message, { description: inv?.length ? `Bermasalah: ${inv.join(", ")}` : undefined });
      } else toast.error("Terjadi kesalahan.");
    } finally {
      setBusy(false);
    }
  }

  const pad = compact ? "p-3" : "p-4 sm:p-6";
  return (
    <div className="rounded-2xl border bg-card">
      <div className={cn("space-y-3", pad)}>
        {!compact && <h2 className="text-lg font-semibold tracking-tight">Konfirmasi kampanye</h2>}
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={disabled}
            maxLength={120}
            placeholder="Nama kampanye (opsional)"
            className="h-9 min-w-48 flex-1 rounded-[10px]"
          />
          {attachment && (
            <div className="flex max-w-full items-center gap-2 rounded-[10px] border bg-muted/40 py-1 pr-1 pl-1.5 text-sm">
              {attachment.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/attachments/${attachment.id}`} alt="" className="size-8 rounded-md object-cover" />
              ) : (
                <FileText className="size-5 text-muted-foreground" />
              )}
              <span className="truncate">{attachment.filename}</span>
              <span className="font-mono text-xs text-muted-foreground">{fmtSize(attachment.size)}</span>
              {!disabled && (
                <button type="button" aria-label="Hapus lampiran" onClick={() => setAttachment(null)} className="rounded-md p-1 hover:bg-muted">
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
        <p className="font-mono text-sm tabular-nums text-muted-foreground">{summary}</p>
        {invalid.length > 0 && (
          <p className="text-sm text-warn">⚠ {invalid.length} nomor tidak valid dilewati: {invalid.map((i) => i.phone).join(", ")}</p>
        )}
        {dupCount > 0 && <p className="text-sm text-warn">{dupCount} duplikat dibuang</p>}
        {status?.activeCampaign && (
          <p className="text-sm text-info">Akan diantrekan setelah {status.activeCampaign.name} selesai.</p>
        )}
      </div>

      <div className={cn("border-t", compact && "max-h-[360px] overflow-y-auto")}>
        <div className="hidden grid-cols-[2.5rem_11rem_1fr_2.5rem] gap-2 border-b px-4 py-2 text-xs font-medium text-muted-foreground sm:grid">
          <span>#</span>
          <span>Nomor</span>
          <span>Pesan</span>
          <span />
        </div>
        {items.map((it, i) => (
          <div
            key={i}
            className="grid grid-cols-[1fr_auto] items-start gap-x-2 gap-y-1 border-b px-4 py-2 last:border-b-0 sm:grid-cols-[2.5rem_11rem_1fr_2.5rem]"
          >
            <span className="hidden font-mono text-sm tabular-nums text-muted-foreground sm:block sm:pt-1">{i + 1}</span>
            <span className="font-mono text-sm tabular-nums sm:pt-1">
              <span className="mr-2 text-muted-foreground sm:hidden">{i + 1}.</span>
              {it.phone}
            </span>
            <span className="order-last col-span-2 sm:order-none sm:col-span-1">
              <MessageCell
                value={it.message}
                disabled={disabled}
                onSave={(v) => setItems((p) => p.map((x, j) => (j === i ? { ...x, message: v } : x)))}
              />
            </span>
            {!disabled ? (
              <Button variant="ghost" size="icon-sm" aria-label="Hapus baris" onClick={() => setItems((p) => p.filter((_, j) => j !== i))}>
                <Trash2 className="size-4" />
              </Button>
            ) : (
              <span />
            )}
          </div>
        ))}
        {n === 0 && <p className="px-4 py-6 text-center text-sm text-muted-foreground">Semua baris dihapus.</p>}
      </div>

      {!disabled && (
        <div className={cn("flex justify-end gap-2 border-t", pad)}>
          {onCancel && (
            <Button variant="outline" onClick={onCancel} className="h-9 rounded-[10px] px-4">
              Batal
            </Button>
          )}
          <Button disabled={n === 0 || busy} onClick={() => setConfirmOpen(true)} className="h-9 rounded-[10px] px-4">
            {busy ? <Loader2 className="animate-spin" /> : <Send />} Konfirmasi &amp; Kirim
          </Button>
        </div>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kirim {n} pesan sekarang?</AlertDialogTitle>
            <AlertDialogDescription>Pesan yang sudah terkirim tidak bisa ditarik.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={submit}>
              {busy && <Loader2 className="animate-spin" />} Kirim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
