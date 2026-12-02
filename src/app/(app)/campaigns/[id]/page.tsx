"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FileText, Loader2, Pause, Play, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError, fmtTime } from "@/lib/client";
import { ERROR_TEXT, type CampaignDetail } from "@/lib/types";
import { CampaignBadge, ItemBadge } from "@/components/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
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

const FILTERS = [
  { key: "all", label: "Semua" },
  { key: "failed", label: "Gagal" },
  { key: "pending", label: "Menunggu" },
] as const;

const fmtSize = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function Countdown({ to }: { to: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.ceil((to - now) / 1000));
  return <>{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</>;
}

export default function CampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [c, setC] = useState<CampaignDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [open, setOpen] = useState<number | null>(null);
  const [dlg, setDlg] = useState<"cancel" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setC(await api<CampaignDetail>(`/api/campaigns/${id}`));
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setNotFound(true);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const final = c?.status === "completed" || c?.status === "cancelled";
  useEffect(() => {
    if (!c || final) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [c, final, load]);

  async function act(action: "pause" | "resume" | "cancel") {
    setBusy(true);
    try {
      await api(`/api/campaigns/${id}/action`, { method: "POST", json: { action } });
      await load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal.");
    } finally {
      setBusy(false);
      setDlg(null);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/api/campaigns/${id}`, { method: "DELETE" });
      toast.success("Kampanye dihapus");
      router.push("/campaigns");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal menghapus.");
      setBusy(false);
      setDlg(null);
    }
  }

  if (notFound)
    return (
      <div className="mx-auto w-full max-w-5xl space-y-3 p-8 text-center">
        <p className="text-lg font-medium">Kampanye tidak ditemukan</p>
        <Link href="/campaigns" className={buttonVariants({ variant: "outline" })}>Kembali ke daftar</Link>
      </div>
    );
  if (!c) return <p className="p-8 text-center text-sm text-muted-foreground">Memuat…</p>;

  const pausable = ["running", "paused_quota", "paused_window", "paused_waha"].includes(c.status);
  const done = c.counts.delivered + c.counts.sent;
  const waiting = c.counts.pending + c.counts.sending;
  const rows = c.items.filter((i) => (filter === "failed" ? i.status === "failed" : filter === "pending" ? i.status === "pending" || i.status === "sending" : true));
  const stats = [
    { label: "Total", v: c.total },
    { label: "Diterima ✓✓", v: c.counts.delivered, cls: "text-brand" },
    { label: "Terkirim ✓", v: c.counts.sent },
    { label: "Gagal", v: c.counts.failed, cls: c.counts.failed ? "text-danger" : "" },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{c.name}</h1>
            <CampaignBadge status={c.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            {c.source === "agent" ? "Agent" : "Manual"} · dibuat {fmtTime(c.createdAt)}
            {c.agentSessionId && (
              <>
                {" · "}
                <Link href={`/agent/${c.agentSessionId}`} className="text-foreground underline-offset-4 hover:underline">
                  Buka sesi agent
                </Link>
              </>
            )}
          </p>
          {c.status === "running" && c.nextSendAt && c.nextSendAt > Date.now() && (
            <p className="font-mono text-sm tabular-nums text-muted-foreground">
              Pesan berikutnya dalam <Countdown to={c.nextSendAt} />
            </p>
          )}
        </div>
        <div className="flex gap-2">
          {pausable && (
            <Button variant="outline" disabled={busy} onClick={() => act("pause")} className="h-9 rounded-[10px]">
              <Pause /> Jeda
            </Button>
          )}
          {c.status === "paused_user" && (
            <Button disabled={busy} onClick={() => act("resume")} className="h-9 rounded-[10px]">
              <Play /> Lanjutkan
            </Button>
          )}
          {!final && (
            <Button variant="destructive" disabled={busy} onClick={() => setDlg("cancel")} className="h-9 rounded-[10px]">
              <XCircle /> Batalkan
            </Button>
          )}
          {final && (
            <Button variant="destructive" disabled={busy} onClick={() => setDlg("delete")} className="h-9 rounded-[10px]">
              <Trash2 /> Hapus
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border bg-card p-4">
            <div className="text-xs text-muted-foreground">{s.label}</div>
            <div className={cn("font-mono text-2xl font-semibold tabular-nums", s.cls)}>{s.v}</div>
            {s.label === "Total" && <div className="font-mono text-xs tabular-nums text-muted-foreground">Menunggu {waiting}</div>}
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-brand transition-all" style={{ width: `${c.total ? (done / c.total) * 100 : 0}%` }} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-mono tabular-nums text-muted-foreground">{done}/{c.total}</span>
          {c.attachment && (
            <span className="flex items-center gap-2 rounded-[10px] border bg-muted/40 px-2 py-1">
              {c.attachment.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/attachments/${c.attachment.id}`} alt="" className="size-6 rounded object-cover" />
              ) : (
                <FileText className="size-4 text-muted-foreground" />
              )}
              {c.attachment.filename}
              <span className="font-mono text-xs text-muted-foreground">{fmtSize(c.attachment.size)}</span>
            </span>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                filter === f.key ? "border-brand/40 bg-brand/15 text-brand" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs font-medium text-muted-foreground">
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Nomor</th>
                <th className="px-4 py-3">Pesan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Waktu kirim</th>
                <th className="px-4 py-3">Alasan gagal</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <Fragment key={i.id}>
                  <tr onClick={() => setOpen(open === i.id ? null : i.id)} className="cursor-pointer border-b last:border-b-0 hover:bg-muted/30">
                    <td className="px-4 py-2.5 font-mono tabular-nums text-muted-foreground">{i.position}</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums">{i.phone}</td>
                    <td className="max-w-64 px-4 py-2.5">
                      <div className={open === i.id ? "whitespace-pre-wrap" : "truncate"}>{i.message}</div>
                    </td>
                    <td className="px-4 py-2.5"><ItemBadge status={i.status} /></td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">{fmtTime(i.sentAt)}</td>
                    <td className="px-4 py-2.5 text-danger" title={i.errorDetail ?? undefined}>
                      {i.error ? (ERROR_TEXT[i.error] ?? i.error) : ""}
                    </td>
                  </tr>
                </Fragment>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">Tidak ada baris.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AlertDialog open={dlg !== null} onOpenChange={(o) => !o && setDlg(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{dlg === "cancel" ? "Batalkan kampanye?" : "Hapus kampanye?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {dlg === "cancel"
                ? "Pesan yang belum terkirim tidak akan dikirim. Pesan yang sudah terkirim tidak bisa ditarik."
                : "Kampanye dan seluruh riwayat pengirimannya akan dihapus permanen."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={busy} onClick={() => (dlg === "cancel" ? act("cancel") : remove())}>
              {busy && <Loader2 className="animate-spin" />} {dlg === "cancel" ? "Batalkan kampanye" : "Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
