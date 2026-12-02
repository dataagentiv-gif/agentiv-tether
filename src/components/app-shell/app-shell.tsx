"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { CampaignBadge } from "@/components/status-badge";
import { Sidebar } from "./sidebar";
import { useStatus } from "./status-context";
import { Bantuan, CaraPakai, halamanDari } from "@/components/help/panduan";

function titleOf(p: string) {
  if (p === "/") return "Beranda";
  if (p.startsWith("/manual")) return "Manual";
  if (p.startsWith("/agent")) return "Agent";
  if (p.startsWith("/campaigns")) return "Kampanye";
  if (p.startsWith("/settings")) return "Settings";
  if (p.startsWith("/panduan")) return "Panduan";
  return "Agentiv Tether";
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function CampaignBar() {
  const { status } = useStatus();
  const c = status?.activeCampaign;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!c) return null;
  return (
    <Link href={`/campaigns/${c.id}`} className="flex shrink-0 items-center gap-2 border-b bg-brand/10 px-4 py-1.5 text-xs hover:bg-brand/15">
      <span className="truncate">
        Kampanye <b>{c.name}</b>
      </span>
      {c.status === "running" ? (
        c.nextSendAt && <span className="shrink-0 text-muted-foreground">· berikutnya dalam <span className="font-mono">{mmss(c.nextSendAt - now)}</span></span>
      ) : (
        <CampaignBadge status={c.status} windowStart={status?.window.start} />
      )}
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { status } = useStatus();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem("tether-sidebar") === "1") setCollapsed(true);
    } catch {}
  }, []);
  useEffect(() => setOpen(false), [pathname]);

  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem("tether-sidebar", c ? "0" : "1");
      } catch {}
      return !c;
    });
  };

  const halaman = halamanDari(pathname);
  const waState = status?.waha;
  const dot = waState === "WORKING" ? "bg-brand" : waState === "STARTING" || waState === "SCAN_QR_CODE" ? "bg-warn" : "bg-danger";

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <aside className={cn("hidden shrink-0 border-r transition-[width] md:block", collapsed ? "w-16" : "w-[260px]")}>
        <Sidebar collapsed={collapsed} />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[260px] border-r shadow-xl">
            <Sidebar collapsed={false} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <button onClick={() => setOpen((o) => !o)} className="rounded-md p-1.5 hover:bg-muted md:hidden" aria-label="Menu">
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
          <button onClick={toggle} className="hidden rounded-md p-1.5 text-muted-foreground hover:bg-muted md:block" aria-label="Ciutkan sidebar">
            {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
          </button>
          <h1 className="truncate text-base font-semibold">{titleOf(pathname)}</h1>
          {halaman && <CaraPakai key={halaman} halaman={halaman} />}
          <div className="ml-auto flex items-center gap-3">
            <Link href="/settings?tab=whatsapp" title={`WhatsApp: ${waState ?? "memuat…"}`} className="flex items-center gap-2 rounded-full px-2 py-1 text-xs text-muted-foreground hover:bg-muted">
              <span className={cn("size-2 rounded-full", status ? dot : "bg-muted-foreground/40")} />
              <span className="hidden sm:inline">{waState === "WORKING" ? "WA terhubung" : "WA terputus"}</span>
            </Link>
            {status && (
              <span className="rounded-full bg-muted px-2.5 py-1 font-mono text-xs">
                {status.quota.used}/{status.quota.limit} <span className="hidden font-sans sm:inline">hari ini</span>
              </span>
            )}
          </div>
        </header>
        <CampaignBar />
        {status?.defaultPassword && pathname !== "/settings" && (
          <Link href="/settings?tab=keamanan" className="shrink-0 border-b bg-warn/10 px-4 py-1.5 text-xs text-warn hover:bg-warn/15">
            Password login masih <b className="font-mono">123456</b>. Ganti di Settings › Keamanan.
          </Link>
        )}
        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
        {/* di chat agent tombol melayang menutupi tombol kirim; Cara pakai tetap ada di header */}
        {!pathname.startsWith("/agent/") && <Bantuan />}
      </div>
    </div>
  );
}
