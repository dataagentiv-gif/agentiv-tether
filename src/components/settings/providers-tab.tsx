"use client";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { api } from "@/lib/client";
import type { Provider } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const PRESETS = [
  { name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1" },
  { name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1" },
  { name: "OpenAI", baseUrl: "https://api.openai.com/v1" },
  { name: "Groq", baseUrl: "https://api.groq.com/openai/v1" },
  { name: "Together", baseUrl: "https://api.together.xyz/v1" },
  { name: "Custom", baseUrl: "" },
];
const field = "h-9 w-full rounded-[10px] border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type Form = { id?: number; name: string; baseUrl: string; apiKey: string; hint?: string };

export function ProvidersTab() {
  const [list, setList] = useState<Provider[] | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [del, setDel] = useState<Provider | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api<Provider[]>("/api/providers").then(setList).catch((e) => toast.error(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    if (!form) return;
    setBusy(true);
    try {
      const body = { name: form.name, baseUrl: form.baseUrl, apiKey: form.apiKey };
      if (form.id) await api(`/api/providers/${form.id}`, { method: "PUT", json: body });
      else await api("/api/providers", { method: "POST", json: body });
      setForm(null);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!del) return;
    const p = del;
    setDel(null);
    try {
      await api(`/api/providers/${p.id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  if (!list) return <p className="text-sm text-muted-foreground">Memuat…</p>;
  const canSave = form && form.name.trim() && form.baseUrl.trim() && (form.id || form.apiKey.trim());

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Provider yang kompatibel dengan OpenAI untuk fitur Agent.</p>
        <Button onClick={() => setForm({ name: "", baseUrl: "", apiKey: "" })} className="rounded-[10px]"><Plus /> Tambah provider</Button>
      </div>
      {list.length === 0 && <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Belum ada provider AI.</p>}
      {list.map((p) => (
        <ProviderCard key={p.id} p={p} reload={load} onEdit={() => setForm({ id: p.id, name: p.name, baseUrl: p.baseUrl, apiKey: "", hint: p.apiKeyHint })} onDelete={() => setDel(p)} />
      ))}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{form?.id ? "Edit provider" : "Tambah provider"}</DialogTitle></DialogHeader>
          {form && (
            <div className="space-y-4">
              {!form.id && (
                <div className="space-y-1.5">
                  <Label htmlFor="preset">Preset</Label>
                  <select id="preset" defaultValue="" className={field} onChange={(e) => {
                    const p = PRESETS.find((x) => x.name === e.target.value);
                    if (p) setForm({ ...form, name: p.name === "Custom" ? "" : p.name, baseUrl: p.baseUrl });
                  }}>
                    <option value="" disabled className="bg-popover">Pilih preset…</option>
                    {PRESETS.map((p) => <option key={p.name} className="bg-popover">{p.name}</option>)}
                  </select>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="pn">Nama</Label>
                <Input id="pn" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-9 rounded-[10px]" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pu">Base URL</Label>
                <Input id="pu" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} placeholder="https://…/v1" className="h-9 rounded-[10px] font-mono" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pk">API key</Label>
                <Input id="pk" type="password" autoComplete="off" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} placeholder={form.id ? `${form.hint} (kosong = tidak diubah)` : "sk-…"} className="h-9 rounded-[10px] font-mono" />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)} className="rounded-[10px]">Batal</Button>
            <Button onClick={save} disabled={busy || !canSave} className="rounded-[10px]">Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus provider?</AlertDialogTitle>
            <AlertDialogDescription>“{del?.name}” beserta daftar modelnya akan dihapus.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove}>Hapus</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ProviderCard({ p, reload, onEdit, onDelete }: { p: Provider; reload: () => void; onEdit: () => void; onDelete: () => void }) {
  const [filter, setFilter] = useState("");
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const sync = () => run(async () => {
    const r = await api<{ added: number }>(`/api/providers/${p.id}/sync-models`, { method: "POST" });
    toast.success(`${r.added} model ditambahkan`);
  });
  const addManual = () => run(async () => {
    await api(`/api/providers/${p.id}/models`, { method: "POST", json: { modelId: manual } });
    setManual("");
  });
  const rm = (id: number) => run(async () => { await api(`/api/models/${id}`, { method: "DELETE" }); });

  const shown = p.models.filter((m) => m.modelId.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="space-y-4 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{p.name}</div>
          <div className="truncate font-mono text-xs text-muted-foreground">{p.baseUrl}</div>
          <div className="mt-1 text-xs text-muted-foreground">
            Key <span className="font-mono">{p.apiKeyHint}</span> · {p.models.length} model
          </div>
        </div>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" disabled={busy} onClick={sync} className="rounded-[10px]"><RefreshCw /> Sync models</Button>
          <Button size="icon" variant="ghost" onClick={onEdit} aria-label="Edit"><Pencil /></Button>
          <Button size="icon" variant="ghost" onClick={onDelete} aria-label="Hapus" className="text-danger"><Trash2 /></Button>
        </div>
      </div>

      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (manual.trim()) addManual(); }}>
        <Input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="ID model, mis. deepseek/deepseek-chat" className="h-9 rounded-[10px] font-mono text-xs" />
        <Button type="submit" variant="secondary" disabled={busy || !manual.trim()} className="rounded-[10px]">Tambah model manual</Button>
      </form>

      {p.models.length > 0 && (
        <div className="space-y-2">
          {p.models.length > 10 && <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Cari model…" className="h-8 rounded-[10px] text-xs" />}
          <ul className="max-h-60 divide-y overflow-y-auto rounded-[10px] border">
            {shown.map((m) => (
              <li key={m.id} className="flex items-center gap-2 px-3 py-1.5 text-xs">
                <span className="truncate font-mono">{m.modelId}</span>
                {m.source === "manual" && <span className="rounded-full bg-muted px-1.5 py-px text-[10px] text-muted-foreground">manual</span>}
                <button onClick={() => rm(m.id)} disabled={busy} aria-label="Hapus model" className="ml-auto rounded p-0.5 text-muted-foreground hover:text-danger"><X className="size-3.5" /></button>
              </li>
            ))}
            {shown.length === 0 && <li className="px-3 py-2 text-xs text-muted-foreground">Tidak ada yang cocok.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
