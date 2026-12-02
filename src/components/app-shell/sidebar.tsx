"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Home, ListChecks, LogOut, Moon, MoreHorizontal, PencilLine, Plus, Settings, Sparkles, Sun, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import type { AgentSessionRow } from "@/lib/types";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useNewSession } from "./new-session";

const NAV = [
  { href: "/", label: "Beranda", icon: Home },
  { href: "/manual", label: "Manual", icon: PencilLine },
  { href: "/agent", label: "Agent", icon: Sparkles },
  { href: "/campaigns", label: "Kampanye", icon: ListChecks },
  { href: "/settings", label: "Settings", icon: Settings },
];

const SES_BADGE = {
  active: { label: "Aktif", cls: "bg-muted text-muted-foreground" },
  running: { label: "Berjalan", cls: "bg-brand/15 text-brand" },
  closed: { label: "Selesai", cls: "bg-info/15 text-info" },
} as const;

export function Sidebar({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { create, busy } = useNewSession();
  const [sessions, setSessions] = useState<AgentSessionRow[]>([]);
  const [del, setDel] = useState<AgentSessionRow | null>(null);

  const load = useCallback(async () => {
    try {
      setSessions(await api<AgentSessionRow[]>("/api/agent/sessions"));
    } catch {
      /* abaikan */
    }
  }, []);
  useEffect(() => {
    load();
  }, [load, pathname]);
  useEffect(() => {
    window.addEventListener("tether:sessions-changed", load);
    return () => window.removeEventListener("tether:sessions-changed", load);
  }, [load]);

  const confirmDelete = async () => {
    if (!del) return;
    const s = del;
    setDel(null);
    try {
      await api(`/api/agent/sessions/${s.id}`, { method: "DELETE" });
      if (pathname === "/agent/" + s.id) router.push("/agent");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const toggleTheme = () => {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("tether-theme", dark ? "dark" : "light");
    } catch {}
  };

  const logout = async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {}
    window.location.href = "/login";
  };

  const item = "flex items-center gap-3 rounded-[10px] px-3 py-2 text-sm transition-colors";

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className={cn("flex h-14 shrink-0 items-center gap-2.5 px-4", collapsed && "justify-center px-0")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-mark.svg" alt="" className="size-7" />
        {!collapsed && (
          <div className="leading-none">
            <div className="text-[9px] font-medium tracking-[0.25em] text-muted-foreground">AGENTIV</div>
            <div className="text-base font-bold">Tether</div>
          </div>
        )}
      </div>

      <nav className="space-y-0.5 px-2">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              title={collapsed ? label : undefined}
              className={cn(item, collapsed && "justify-center px-0", active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground")}
            >
              <Icon className="size-4 shrink-0" />
              {!collapsed && label}
            </Link>
          );
        })}
      </nav>

      <div className="mx-4 my-3 border-t" />

      {collapsed ? (
        <div className="px-2">
          <button onClick={create} disabled={busy} title="Sesi baru" className={cn(item, "w-full justify-center px-0 text-muted-foreground hover:bg-muted/60 hover:text-foreground")}>
            <Plus className="size-4" />
          </button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col px-2">
          <div className="px-3 pb-1 text-[10px] font-medium tracking-[0.15em] text-muted-foreground">SESI AGENT</div>
          <button onClick={create} disabled={busy} className={cn(item, "text-brand hover:bg-brand/10 disabled:opacity-50")}>
            <Plus className="size-4" /> Sesi baru
          </button>
          <div className="mt-1 min-h-0 flex-1 space-y-0.5 overflow-y-auto">
            {sessions.length === 0 && <p className="px-3 py-2 text-xs text-muted-foreground">Belum ada sesi.</p>}
            {sessions.map((s) => {
              const b = SES_BADGE[s.status];
              const current = pathname === "/agent/" + s.id;
              return (
                <div key={s.id} className={cn("group flex items-center rounded-[10px] pr-1", current ? "bg-muted" : "hover:bg-muted/60")}>
                  <Link href={"/agent/" + s.id} onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-sm">
                    <span className="truncate">{s.title || "Sesi baru"}</span>
                    <span className={cn("ml-auto shrink-0 rounded-full px-1.5 py-px text-[10px] font-medium", b.cls)}>{b.label}</span>
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger className="rounded-md p-1 text-muted-foreground opacity-100 hover:bg-background md:opacity-0 md:group-hover:opacity-100 aria-expanded:opacity-100" aria-label="Menu sesi">
                      <MoreHorizontal className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => setDel(s)} className="text-danger">
                        <Trash2 className="size-4" /> Hapus sesi
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {collapsed && <div className="flex-1" />}

      <div className={cn("flex shrink-0 gap-1 border-t p-2", collapsed && "flex-col")}>
        <button onClick={toggleTheme} title="Ganti tema" className={cn(item, "flex-1 justify-center text-muted-foreground hover:bg-muted/60 hover:text-foreground", !collapsed && "justify-start")}>
          <Moon className="size-4 dark:hidden" />
          <Sun className="hidden size-4 dark:block" />
          {!collapsed && <span>Tema</span>}
        </button>
        <button onClick={logout} title="Keluar" className={cn(item, "justify-center text-muted-foreground hover:bg-muted/60 hover:text-foreground", !collapsed && "justify-start")}>
          <LogOut className="size-4" />
          {!collapsed && <span>Keluar</span>}
        </button>
      </div>

      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus sesi ini?</AlertDialogTitle>
            <AlertDialogDescription>“{del?.title || "Sesi baru"}” akan dihapus beserta percakapannya.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDelete}>Hapus</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
