"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, fmtDuration } from "@/lib/client";
import type { Settings } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

const ZONES = ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "Asia/Singapore", "UTC"];
const field = "h-9 w-full rounded-[10px] border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function DeliveryTab() {
  const [s, setS] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Settings>("/api/settings").then(setS).catch((e) => toast.error(e.message));
  }, []);
  if (!s) return <p className="text-sm text-muted-foreground">Memuat…</p>;

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS({ ...s, [k]: v });
  const num = (k: "dailyLimit" | "minDelaySec" | "maxDelaySec") => (e: React.ChangeEvent<HTMLInputElement>) => set(k, Number(e.target.value));
  const delayErr = s.maxDelaySec < s.minDelaySec ? "Jeda maks harus ≥ jeda min." : "";
  const zones = ZONES.includes(s.timezone) ? ZONES : [s.timezone, ...ZONES];

  const save = async () => {
    setBusy(true);
    try {
      setS(await api<Settings>("/api/settings", { method: "PUT", json: s }));
      toast.success("Pengaturan disimpan");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 rounded-2xl border bg-card p-6">
      <div className="space-y-1.5">
        <Label htmlFor="dl">Kuota harian</Label>
        <Input id="dl" type="number" min={1} max={1000} value={s.dailyLimit} onChange={num("dailyLimit")} className="h-9 rounded-[10px] font-mono" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="min">Jeda min (detik)</Label>
          <Input id="min" type="number" min={5} value={s.minDelaySec} onChange={num("minDelaySec")} className="h-9 rounded-[10px] font-mono" />
          <p className="text-xs text-muted-foreground">= {fmtDuration(s.minDelaySec)}</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="max">Jeda maks (detik)</Label>
          <Input id="max" type="number" max={3600} value={s.maxDelaySec} onChange={num("maxDelaySec")} aria-invalid={!!delayErr} className="h-9 rounded-[10px] font-mono" />
          <p className={delayErr ? "text-xs text-danger" : "text-xs text-muted-foreground"}>{delayErr || `= ${fmtDuration(s.maxDelaySec)}`}</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ws">Jam mulai</Label>
          <input id="ws" type="time" value={s.windowStart} onChange={(e) => set("windowStart", e.target.value)} className={field} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="we">Jam selesai</Label>
          <input id="we" type="time" value={s.windowEnd} onChange={(e) => set("windowEnd", e.target.value)} className={field} />
        </div>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">Jam mulai = jam selesai berarti kirim 24 jam.</p>
      <div className="space-y-1.5">
        <Label htmlFor="tz">Zona waktu</Label>
        <select id="tz" value={s.timezone} onChange={(e) => set("timezone", e.target.value)} className={field}>
          {zones.map((z) => <option key={z} value={z} className="bg-popover">{z}</option>)}
        </select>
      </div>
      <div className="flex items-start justify-between gap-4 rounded-xl border p-4">
        <div className="space-y-1">
          <Label htmlFor="typing">Simulasi mengetik</Label>
          <p className="text-xs text-muted-foreground">
            Penerima melihat &quot;sedang mengetik…&quot; 2–8 detik (tergantung panjang pesan) sebelum pesan masuk. Membuat pengiriman lebih mirip manusia.
          </p>
        </div>
        <Switch id="typing" checked={s.typingEnabled} onCheckedChange={(v) => set("typingEnabled", v)} />
      </div>
      <Button onClick={save} disabled={busy || !!delayErr} className="rounded-[10px]">Simpan</Button>
    </div>
  );
}
