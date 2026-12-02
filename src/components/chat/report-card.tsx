import Link from "next/link";
import { CheckCheck, Check, X, Ban } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ERROR_TEXT, type Report } from "@/lib/types";
import { fmtTime } from "@/lib/client";

export function ReportCard({ r }: { r: Report }) {
  const stats = [
    { label: "Diterima", value: r.counts.delivered, icon: CheckCheck, cls: "text-brand" },
    { label: "Terkirim", value: r.counts.sent, icon: Check, cls: "text-foreground" },
    { label: "Gagal", value: r.counts.failed, icon: X, cls: "text-danger" },
    ...(r.counts.cancelled ? [{ label: "Batal", value: r.counts.cancelled, icon: Ban, cls: "text-muted-foreground" }] : []),
  ];
  return (
    <div className="rounded-2xl border bg-card p-4 md:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-medium">{r.status === "completed" ? "Laporan kampanye selesai" : "Kampanye dibatalkan"}</p>
        <p className="text-xs text-muted-foreground">
          {fmtTime(r.startedAt)} → {fmtTime(r.finishedAt)}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl bg-muted/60 p-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <s.icon className={`size-3.5 ${s.cls}`} /> {s.label}
            </div>
            <p className="mt-1 font-mono text-xl tabular-nums">
              {s.value}
              <span className="text-xs text-muted-foreground">/{r.total}</span>
            </p>
          </div>
        ))}
      </div>
      {r.failed.length > 0 && (
        <div className="mt-3 space-y-1 text-sm">
          <p className="text-xs text-muted-foreground">Nomor gagal:</p>
          {r.failed.map((f) => (
            <p key={f.phone} className="flex flex-wrap gap-x-2">
              <span className="font-mono">{f.phone}</span>
              <span className="text-danger">{(f.error && ERROR_TEXT[f.error]) ?? f.error ?? "Gagal"}</span>
            </p>
          ))}
        </div>
      )}
      <Link href={`/campaigns/${r.campaignId}`} className={buttonVariants({ variant: "outline", size: "sm", className: "mt-4" })}>
        Lihat detail kampanye
      </Link>
    </div>
  );
}
