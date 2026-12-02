"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { PencilLine, Sparkles, TriangleAlert } from "lucide-react";
import { api } from "@/lib/client";
import type { CampaignListRow } from "@/lib/types";
import { buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { CampaignBadge } from "@/components/status-badge";
import { useStatus } from "@/components/app-shell/status-context";
import { useNewSession } from "@/components/app-shell/new-session";

const cardCls = "group rounded-2xl border bg-card p-6 text-left transition-colors hover:border-brand/50";

export default function Beranda() {
  const { status } = useStatus();
  const { create, busy } = useNewSession();
  const [rows, setRows] = useState<CampaignListRow[] | null>(null);

  useEffect(() => {
    api<CampaignListRow[]>("/api/campaigns").then((r) => setRows(r.slice(0, 5))).catch(() => setRows([]));
  }, []);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4 md:p-8">
      {status && status.waha !== "WORKING" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          <span className="flex items-center gap-2"><TriangleAlert className="size-4" /> WhatsApp belum terhubung.</span>
          <Link href="/settings?tab=whatsapp" className={buttonVariants({ size: "sm", variant: "destructive" })}>Hubungkan</Link>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Link href="/manual" className={cardCls}>
          <PencilLine className="mb-4 size-6 text-brand" />
          <h2 className="text-lg font-semibold">Manual</h2>
          <p className="mt-1 text-sm text-muted-foreground">Tempel nomor dan pesan sendiri. Cocok kalau pesannya sudah siap.</p>
        </Link>
        <button onClick={create} disabled={busy} className={cardCls}>
          <Sparkles className="mb-4 size-6 text-brand" />
          <h2 className="text-lg font-semibold">Agent</h2>
          <p className="mt-1 text-sm text-muted-foreground">Ngobrol dengan AI untuk menyusun pesan per client.</p>
        </button>
      </div>

      <section>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground">Kampanye terakhir</h2>
        {rows && rows.length === 0 && <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Belum ada kampanye. Mulai dari Manual atau Agent di atas.</p>}
        <div className="space-y-2">
          {rows?.map((c) => {
            const done = c.counts.delivered + c.counts.sent;
            return (
              <Link key={c.id} href={`/campaigns/${c.id}`} className="block rounded-2xl border bg-card p-4 transition-colors hover:border-brand/50">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium">{c.name}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{c.source === "agent" ? "Agent" : "Manual"}</span>
                  <span className="ml-auto"><CampaignBadge status={c.status} /></span>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <Progress value={c.total ? (done / c.total) * 100 : 0} className="flex-1" />
                  <span className="font-mono text-xs text-muted-foreground">{done}/{c.total}</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
