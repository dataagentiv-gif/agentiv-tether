"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Pause, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { CampaignBadge } from "@/components/status-badge";
import { api } from "@/lib/client";
import type { CampaignDetail } from "@/lib/types";

/** Panel progress pengganti composer saat sesi `running`. Memanggil onFinished saat kampanye final. */
export function CampaignProgress({ campaignId, onFinished }: { campaignId: number; onFinished: () => void }) {
  const [c, setC] = useState<CampaignDetail | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const d = await api<CampaignDetail>(`/api/campaigns/${campaignId}`);
        if (!alive) return;
        setC(d);
        if (d.status === "completed" || d.status === "cancelled") onFinished();
      } catch {}
    };
    load();
    const t = setInterval(load, 5000);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => { alive = false; clearInterval(t); clearInterval(clock); };
  }, [campaignId, onFinished]);

  const act = async (action: "pause" | "resume" | "cancel") => {
    try {
      await api(`/api/campaigns/${campaignId}/action`, { method: "POST", json: { action } });
      setC((x) => (x ? { ...x, status: action === "pause" ? "paused_user" : action === "resume" ? "running" : "cancelled" } : x));
      if (action === "cancel") onFinished();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  if (!c) return <div className="h-24 animate-pulse rounded-2xl border bg-card" />;
  const done = c.counts.sent + c.counts.delivered + c.counts.failed;
  const wait = c.status === "running" && c.nextSendAt && c.nextSendAt > now ? Math.ceil((c.nextSendAt - now) / 1000) : 0;

  return (
    <div className="rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Link href={`/campaigns/${c.id}`} className="truncate font-medium hover:underline">{c.name}</Link>
          <CampaignBadge status={c.status} />
        </div>
        <div className="flex gap-2">
          {c.status === "paused_user" ? (
            <Button size="sm" variant="outline" onClick={() => act("resume")}><Play className="size-3.5" /> Lanjutkan</Button>
          ) : c.status !== "queued" ? (
            <Button size="sm" variant="outline" onClick={() => act("pause")}><Pause className="size-3.5" /> Jeda</Button>
          ) : null}
          <AlertDialog>
            <AlertDialogTrigger render={<Button size="sm" variant="outline" className="text-danger" />}>
              <Square className="size-3.5" /> Batalkan
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Batalkan kampanye?</AlertDialogTitle>
                <AlertDialogDescription>Pesan yang belum terkirim tidak akan dikirim. Pesan yang sudah terkirim tetap ada di WhatsApp penerima.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Kembali</AlertDialogCancel>
                <AlertDialogAction onClick={() => act("cancel")}>Batalkan kampanye</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      <Progress value={(done / Math.max(c.total, 1)) * 100} className="mt-3" />
      <div className="mt-2 flex flex-wrap justify-between gap-2 font-mono text-xs tabular-nums text-muted-foreground">
        <span>
          {done}/{c.total} diproses · ✓✓ {c.counts.delivered} · ✓ {c.counts.sent} · gagal {c.counts.failed}
        </span>
        {wait > 0 && <span>berikutnya dalam {Math.floor(wait / 60)}:{String(wait % 60).padStart(2, "0")}</span>}
      </div>
    </div>
  );
}
