"use client";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useStatus } from "@/components/app-shell/status-context";

export function SecurityTab() {
  const { status, refresh } = useStatus();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const err =
    next && next.length < 6 ? "Minimal 6 karakter." : confirm && confirm !== next ? "Konfirmasi tidak sama." : "";

  const save = async () => {
    setBusy(true);
    try {
      await api("/api/settings/password", { method: "PUT", json: { current, next } });
      toast.success("Password diganti");
      setCurrent("");
      setNext("");
      setConfirm("");
      refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 rounded-2xl border bg-card p-6">
      <div>
        <p className="font-medium">Ganti password login</p>
        <p className="text-sm text-muted-foreground">
          {status?.defaultPassword ? "Kamu masih memakai password bawaan 123456. Ganti sekarang." : "Password disimpan sebagai hash di database."}
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-cur">Password lama</Label>
        <Input id="pw-cur" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className="h-9 rounded-[10px]" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="pw-new">Password baru</Label>
          <Input id="pw-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className="h-9 rounded-[10px]" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pw-conf">Ulangi password baru</Label>
          <Input id="pw-conf" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="h-9 rounded-[10px]" />
        </div>
      </div>
      {err && <p className="-mt-2 text-xs text-danger">{err}</p>}
      <Button onClick={save} disabled={busy || !current || !next || next !== confirm || !!err} className="rounded-[10px]">
        Simpan password
      </Button>
    </div>
  );
}
