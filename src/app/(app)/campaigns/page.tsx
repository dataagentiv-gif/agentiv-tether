"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MoreHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError, fmtTime } from "@/lib/client";
import type { CampaignListRow } from "@/lib/types";
import { CampaignBadge } from "@/components/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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

const TABS = [
  { key: "", label: "Semua" },
  { key: "active", label: "Aktif" },
  { key: "done", label: "Selesai" },
] as const;

const isFinal = (s: string) => s === "completed" || s === "cancelled";

export default function CampaignsPage() {
  const [tab, setTab] = useState<string>("");
  const [rows, setRows] = useState<CampaignListRow[] | null>(null);
  const [del, setDel] = useState<CampaignListRow | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await api<CampaignListRow[]>("/api/campaigns" + (tab ? `?status=${tab}` : "")));
    } catch (e) {
      if (e instanceof ApiError) toast.error(e.message);
    }
  }, [tab]);

  useEffect(() => {
    setRows(null);
    load();
  }, [load]);

  const live = rows?.some((r) => !isFinal(r.status));
  useEffect(() => {
    if (!live) return;
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [live, load]);

  async function remove() {
    if (!del) return;
    try {
      await api(`/api/campaigns/${del.id}`, { method: "DELETE" });
      toast.success("Kampanye dihapus");
      load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal menghapus.");
    }
    setDel(null);
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Kampanye</h1>
        <div className="flex gap-1 rounded-[10px] bg-muted p-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "rounded-lg px-3 py-1 text-sm transition-colors",
                tab === t.key ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card">
        {rows === null ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Memuat…</p>
        ) : rows.length === 0 ? (
          <div className="space-y-3 p-10 text-center">
            <p className="text-sm text-muted-foreground">Belum ada kampanye.</p>
            <Link href="/manual" className={buttonVariants({ className: "h-9 rounded-[10px] px-4" })}>
              Buat kampanye manual
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">Nama</th>
                  <th className="px-4 py-3">Sumber</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Progres</th>
                  <th className="px-4 py-3">Dibuat</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const done = r.counts.delivered + r.counts.sent;
                  const active = !isFinal(r.status);
                  return (
                    <tr key={r.id} className="border-b last:border-b-0 hover:bg-muted/30">
                      <td className="max-w-64 truncate px-4 py-3 font-medium">
                        <Link href={`/campaigns/${r.id}`} className="hover:underline">
                          {r.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{r.source === "agent" ? "Agent" : "Manual"}</td>
                      <td className="px-4 py-3">
                        <CampaignBadge status={r.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                            <div className="h-full bg-brand" style={{ width: `${r.total ? (done / r.total) * 100 : 0}%` }} />
                          </div>
                          <span className="font-mono text-xs tabular-nums text-muted-foreground">
                            {done}/{r.total}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{fmtTime(r.createdAt)}</td>
                      <td className="px-2">
                        <DropdownMenu>
                          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Aksi" />}>
                            <MoreHorizontal />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              variant="destructive"
                              disabled={active}
                              title={active ? "Batalkan dulu kampanye ini" : undefined}
                              onClick={() => setDel(r)}
                            >
                              <Trash2 /> Hapus
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus kampanye?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{del?.name}&rdquo; dan seluruh riwayat pengirimannya akan dihapus permanen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove}>
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
