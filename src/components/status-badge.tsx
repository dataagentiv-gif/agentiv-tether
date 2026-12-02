import { cn } from "@/lib/utils";
import type { CampaignStatus, ItemStatus } from "@/lib/types";

// docs/design.md §2 — badge status
const CAMPAIGN: Record<CampaignStatus, { label: string; cls: string; pulse?: boolean }> = {
  queued: { label: "Antre", cls: "bg-muted text-muted-foreground" },
  running: { label: "Berjalan", cls: "bg-brand/15 text-brand", pulse: true },
  paused_user: { label: "Dijeda", cls: "bg-warn/15 text-warn" },
  paused_quota: { label: "Kuota habis · lanjut besok", cls: "bg-warn/15 text-warn" },
  paused_window: { label: "Di luar jam kirim", cls: "bg-warn/15 text-warn" },
  paused_waha: { label: "WhatsApp terputus", cls: "bg-danger/15 text-danger" },
  completed: { label: "Selesai", cls: "bg-info/15 text-info" },
  cancelled: { label: "Dibatalkan", cls: "bg-muted text-muted-foreground" },
};

const ITEM: Record<ItemStatus, { label: string; cls: string; pulse?: boolean }> = {
  pending: { label: "Menunggu", cls: "bg-muted text-muted-foreground" },
  sending: { label: "Mengirim", cls: "bg-brand/15 text-brand", pulse: true },
  sent: { label: "Terkirim ✓", cls: "bg-muted text-foreground" },
  delivered: { label: "Diterima ✓✓", cls: "bg-brand/15 text-brand" },
  failed: { label: "Gagal", cls: "bg-danger/15 text-danger" },
  cancelled: { label: "Batal", cls: "bg-muted text-muted-foreground" },
};

function Pill({ label, cls, pulse }: { label: string; cls: string; pulse?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", cls)}>
      {pulse && <span className="size-1.5 animate-pulse rounded-full bg-current" />}
      {label}
    </span>
  );
}

export function CampaignBadge({ status, windowStart }: { status: CampaignStatus; windowStart?: string }) {
  const b = CAMPAIGN[status];
  const label = status === "paused_window" && windowStart ? `Di luar jam kirim · lanjut ${windowStart}` : b.label;
  return <Pill {...b} label={label} />;
}

export function ItemBadge({ status }: { status: ItemStatus }) {
  return <Pill {...ITEM[status]} />;
}
