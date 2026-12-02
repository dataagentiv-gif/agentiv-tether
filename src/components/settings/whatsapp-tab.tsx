"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useStatus } from "@/components/app-shell/status-context";
import type { Status } from "@/lib/types";

const LABEL: Record<Status["waha"], { text: string; cls: string }> = {
  WORKING: { text: "Terhubung", cls: "bg-brand/15 text-brand" },
  STARTING: { text: "Memulai…", cls: "bg-warn/15 text-warn" },
  SCAN_QR_CODE: { text: "Menunggu scan QR", cls: "bg-warn/15 text-warn" },
  STOPPED: { text: "Berhenti", cls: "bg-muted text-muted-foreground" },
  FAILED: { text: "Gagal", cls: "bg-danger/15 text-danger" },
  UNREACHABLE: { text: "Tidak terjangkau", cls: "bg-danger/15 text-danger" },
};

export function WhatsAppTab() {
  const { status, refresh } = useStatus();
  const [busy, setBusy] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [qrTick, setQrTick] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [refresh]);

  const waha = status?.waha;
  useEffect(() => {
    if (waha !== "SCAN_QR_CODE") return;
    const t = setInterval(() => setQrTick(Date.now()), 15_000);
    return () => clearInterval(t);
  }, [waha]);

  // QR WhatsApp memang berganti ~20 detik dan WAHA menyerah (FAILED) setelah beberapa putaran.
  // Selama tab ini terbuka & user sedang menyambungkan, buat QR baru otomatis supaya scan tidak dikejar waktu.
  const renewing = useRef(true); // halaman ini dibuka untuk menyambungkan WA; mati setelah ±10x renew tanpa scan
  const renewCount = useRef(0);
  useEffect(() => {
    if (waha === "SCAN_QR_CODE") renewing.current = true;
    if (waha === "WORKING") { renewing.current = false; renewCount.current = 0; }
    if (waha !== "FAILED" || !renewing.current || busy) return;
    if (renewCount.current >= 10) { renewing.current = false; return; } // ±10 menit tanpa scan -> berhenti, tampilkan tombol lagi
    renewCount.current++;
    api("/api/waha/session", { method: "POST", json: { action: "restart" } }).then(refresh).catch(() => {});
  }, [waha, busy, refresh]);

  const act = async (action: "start" | "restart" | "logout") => {
    if (action !== "logout") { renewing.current = true; renewCount.current = 0; }
    setBusy(true);
    try {
      await api("/api/waha/session", { method: "POST", json: { action } });
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!status) return <p className="text-sm text-muted-foreground">Memuat…</p>;
  const l = status.waha === "FAILED" && renewing.current ? { text: "Membuat QR baru…", cls: "bg-warn/15 text-warn" } : LABEL[status.waha];

  return (
    <div className="space-y-5 rounded-2xl border bg-card p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", l.cls)}>{l.text}</span>
        {status.me && <span className="font-mono text-sm">{status.me}</span>}
      </div>

      {status.waha === "UNREACHABLE" && <p className="text-sm text-danger">WAHA tidak bisa dihubungi. Pastikan container waha berjalan.</p>}

      {status.waha === "SCAN_QR_CODE" && (
        <div className="flex flex-col gap-5 sm:flex-row">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/waha/qr?t=${qrTick}`} alt="QR WhatsApp" className="size-56 rounded-xl border bg-white p-2" />
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>Buka WhatsApp di HP</li>
            <li>Perangkat tertaut</li>
            <li>Tautkan perangkat</li>
            <li>Scan QR ini</li>
            <li className="list-none pt-2 text-xs">Santai aja. QR berganti sendiri dan kalau kedaluwarsa langsung dibuatkan yang baru selama halaman ini terbuka.</li>
          </ol>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(status.waha === "STOPPED" || status.waha === "FAILED") && (
          <Button disabled={busy} onClick={() => act("start")} className="rounded-[10px]">Mulai sesi</Button>
        )}
        {status.waha !== "UNREACHABLE" && (
          <Button variant="outline" disabled={busy} onClick={() => act("restart")} className="rounded-[10px]">Restart</Button>
        )}
        {status.waha === "WORKING" && (
          <Button variant="destructive" disabled={busy} onClick={() => setConfirmLogout(true)} className="rounded-[10px]">Logout</Button>
        )}
      </div>

      <AlertDialog open={confirmLogout} onOpenChange={setConfirmLogout}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Logout WhatsApp?</AlertDialogTitle>
            <AlertDialogDescription>Perangkat akan terputus dan kamu harus scan QR lagi untuk menghubungkan.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { setConfirmLogout(false); act("logout"); }}>Logout</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
