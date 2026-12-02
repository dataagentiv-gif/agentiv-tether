"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowUp, FileText, Loader2, Paperclip, Plus, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmTable } from "@/components/confirm-table";
import { ModelPicker } from "@/components/chat/model-picker";
import { ReportCard } from "@/components/chat/report-card";
import { CampaignProgress } from "@/components/chat/campaign-progress";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import type { AgentSession, Attachment, Draft, Provider, Report } from "@/lib/types";

const EXAMPLES = ["Saya punya draft pesan", "Buatkan pesan follow-up proposal", "Follow-up invoice yang belum dibayar"];
const notifySidebar = () => window.dispatchEvent(new Event("tether:sessions-changed"));

type Bubble = { key: string; role: "user" | "assistant" | "error"; text: string; attachment?: Attachment | null };

export default function AgentSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const [session, setSession] = useState<AgentSession | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [live, setLive] = useState<Bubble[]>([]); // bubble giliran yang sedang berjalan
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftKey, setDraftKey] = useState(0);
  const [text, setText] = useState("");
  const [att, setAtt] = useState<Attachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastText, setLastText] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    try {
      const s = await api<AgentSession>(`/api/agent/sessions/${sessionId}`);
      setSession(s);
      setDraft(s.draft);
      setLive([]);
    } catch {
      setNotFound(true);
    }
  }, [sessionId]);

  useEffect(() => {
    load();
    api<Provider[]>("/api/providers").then(setProviders).catch(() => {});
  }, [load]);

  // Pilih otomatis provider/model pertama kalau sesi belum punya.
  useEffect(() => {
    if (!session || session.status !== "active" || session.modelId) return;
    const p = providers.find((x) => x.models.length);
    if (p) changeModel(p.id, p.models[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id, providers]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [session?.messages.length, live, draft]);

  async function changeModel(providerId: number, modelId: number) {
    try {
      await api(`/api/agent/sessions/${sessionId}`, { method: "PATCH", json: { providerId, modelId } });
      setSession((s) => (s ? { ...s, providerId, modelId } : s));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function upload(file: File) {
    if (file.size > 16 * 1024 * 1024) return toast.error("Ukuran file maksimal 16 MB.");
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("agentSessionId", sessionId);
      setAtt(await api<Attachment>("/api/attachments", { method: "POST", body: fd }));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function send(raw?: string) {
    const msg = (raw ?? text).trim();
    if (!msg || busy) return;
    setBusy(true);
    setLastText(msg);
    setText("");
    const sentAtt = att;
    setAtt(null);
    const aKey = `a${Date.now()}`;
    setLive((l) => [
      ...l.filter((b) => b.role !== "error"),
      { key: `u${Date.now()}`, role: "user", text: msg, attachment: sentAtt },
      { key: aKey, role: "assistant", text: "" },
    ]);
    const isFirst = !session?.messages.length;

    try {
      const res = await fetch(`/api/agent/sessions/${sessionId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: msg, attachmentId: sentAtt?.id }),
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.message ?? "Gagal mengirim pesan.");
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      let cur = aKey; // bubble assistant yang sedang menerima delta
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const chunk = buf.slice(0, i);
          buf = buf.slice(i + 2);
          const ev = /^event: (.*)$/m.exec(chunk)?.[1];
          const data = JSON.parse(/^data: (.*)$/m.exec(chunk)?.[1] ?? "{}");
          if (ev === "delta") {
            const k = cur;
            setLive((l) => l.map((b) => (b.key === k ? { ...b, text: b.text + data.text } : b)));
          } else if (ev === "draft") {
            setDraft(data);
            setDraftKey((k) => k + 1);
            // teks setelah tool call masuk ke bubble baru
            const k = (cur = `a${Date.now()}`);
            setLive((l) => [...l, { key: k, role: "assistant", text: "" }]);
          } else if (ev === "error") {
            setLive((l) => [...l, { key: `e${Date.now()}`, role: "error", text: data.message }]);
          }
        }
      }
    } catch (e) {
      setLive((l) => [...l, { key: `e${Date.now()}`, role: "error", text: (e as Error).message }]);
    } finally {
      setBusy(false);
      if (isFirst) notifySidebar();
      // sinkron dengan DB, tapi pertahankan bubble error
      const s = await api<AgentSession>(`/api/agent/sessions/${sessionId}`).catch(() => null);
      if (s) {
        setSession(s);
        setDraft(s.draft);
        setDraftKey((k) => k + 1); // draft dari DB membawa objek lampiran lengkap
        setLive((l) => l.filter((b) => b.role === "error"));
      }
      taRef.current?.focus();
    }
  }

  const onFinished = useCallback(() => {
    load();
    notifySidebar();
  }, [load]);

  async function newSession() {
    const s = await api<{ id: string }>("/api/agent/sessions", { method: "POST", json: { providerId: session?.providerId, modelId: session?.modelId } });
    notifySidebar();
    router.push(`/agent/${s.id}`);
  }

  if (notFound) {
    return (
      <div className="grid h-full place-items-center p-8 text-center text-muted-foreground">
        <div>
          <p>Sesi tidak ditemukan.</p>
          <Button className="mt-4" onClick={newSession}><Plus className="size-4" /> Sesi baru</Button>
        </div>
      </div>
    );
  }
  if (!session) return <div className="grid h-full place-items-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>;

  const active = session.status === "active";
  const persisted = session.messages;
  // Bubble live hanya ditampilkan selama giliran berjalan (setelah selesai, data diambil ulang dari DB).
  const bubbles: (Bubble & { report?: Report })[] = [
    ...persisted.map((m) =>
      m.role === "report"
        ? { key: `m${m.id}`, role: "assistant" as const, text: "", report: m.content as Report }
        : { key: `m${m.id}`, role: m.role, text: m.content as string, attachment: m.attachment },
    ),
    ...live,
  ];
  const empty = bubbles.length === 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2.5">
        <p className="truncate text-sm text-muted-foreground">{session.title}</p>
        <ModelPicker providers={providers} providerId={session.providerId} modelId={session.modelId} disabled={!active || busy} onChange={changeModel} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6">
          {empty && (
            <div className="flex flex-col items-center pt-[12vh] text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/logo-mark.svg" alt="" className="size-14" />
              <p className="mt-5 max-w-md text-muted-foreground">
                Tempel nomor WA client, lalu bilang sudah punya draft atau minta dibuatkan.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {EXAMPLES.map((e) => (
                  <button key={e} onClick={() => { setText(e + ": "); taRef.current?.focus(); }} className="rounded-full border px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
                    {e}
                  </button>
                ))}
              </div>
            </div>
          )}

          {bubbles.map((b) =>
            b.report ? (
              <ReportCard key={b.key} r={b.report} />
            ) : b.role === "user" ? (
              <div key={b.key} className="flex justify-end">
                <div className="max-w-[85%] space-y-2 rounded-2xl rounded-br-md bg-secondary px-4 py-2.5">
                  {b.attachment && <AttachmentChip a={b.attachment} />}
                  <p className="whitespace-pre-wrap break-words text-sm">{b.text}</p>
                </div>
              </div>
            ) : b.role === "error" ? (
              <div key={b.key} className="flex flex-wrap items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
                <span className="flex-1">{b.text}</span>
                {lastText && active && (
                  <Button size="sm" variant="ghost" className="h-7 text-danger" onClick={() => send(lastText)} disabled={busy}>
                    <RotateCcw className="size-3.5" /> Coba lagi
                  </Button>
                )}
              </div>
            ) : b.text ? (
              <p key={b.key} className="whitespace-pre-wrap break-words text-sm leading-relaxed">{b.text}</p>
            ) : busy && b.key === live.at(-1)?.key ? (
              <p key={b.key} className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> mengetik…</p>
            ) : null,
          )}

          {draft && active && (
            <ConfirmTable
              key={draftKey}
              compact
              source="agent"
              agentSessionId={session.id}
              initial={{ name: draft.name, items: draft.items, attachment: draft.attachment ?? null, invalid: draft.invalid }}
              onCreated={() => { load(); notifySidebar(); }}
            />
          )}
          <div ref={bottom} />
        </div>
      </div>

      <div className="border-t bg-background/80 px-4 py-3 backdrop-blur">
        <div className="mx-auto w-full max-w-3xl">
          {session.status === "running" && session.campaignId ? (
            <CampaignProgress campaignId={session.campaignId} onFinished={onFinished} />
          ) : session.status === "closed" ? (
            <div className="flex flex-wrap items-center justify-center gap-3 py-2 text-sm text-muted-foreground">
              Sesi selesai.
              <Button size="sm" onClick={newSession}><Plus className="size-4" /> Mulai sesi baru</Button>
            </div>
          ) : (
            <div className="rounded-2xl border bg-card p-2 focus-within:ring-1 focus-within:ring-ring">
              {(att || uploading) && (
                <div className="px-2 pb-2 pt-1">
                  {uploading ? (
                    <span className="inline-flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> Mengupload…</span>
                  ) : (
                    att && <AttachmentChip a={att} onRemove={() => setAtt(null)} />
                  )}
                </div>
              )}
              <textarea
                ref={taRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send();
                  }
                }}
                rows={1}
                placeholder="Tempel nomor & tulis pesan…"
                className="field-sizing-content max-h-60 min-h-11 w-full resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground"
              />
              <div className="flex items-center justify-between">
                <input ref={fileRef} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
                <Button size="icon" variant="ghost" className="size-8" onClick={() => fileRef.current?.click()} disabled={uploading} title="Lampirkan gambar atau dokumen">
                  <Paperclip className="size-4" />
                </Button>
                <Button size="icon" className="size-8 rounded-full" onClick={() => send()} disabled={busy || !text.trim() || !session.modelId}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AttachmentChip({ a, onRemove }: { a: Attachment; onRemove?: () => void }) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-2 rounded-lg border bg-background px-2 py-1 text-xs")}>
      {a.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/attachments/${a.id}`} alt="" className="size-6 rounded object-cover" />
      ) : (
        <FileText className="size-4 text-muted-foreground" />
      )}
      <span className="truncate">{a.filename}</span>
      {onRemove && (
        <button onClick={onRemove} className="text-muted-foreground hover:text-foreground" aria-label="Hapus lampiran">
          <X className="size-3.5" />
        </button>
      )}
    </span>
  );
}
