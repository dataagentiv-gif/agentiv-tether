// docs/architecture.md §9.3 — P2 agent loop, 1 tool, maks 4 iterasi per giliran user.
import type OpenAI from "openai";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { agentMessages, agentSessions, attachments, models } from "@/db/schema";
import { clientFor } from "@/lib/providers";
import { SYSTEM_PROMPT } from "./prompt";
import { TOOLS, runTool } from "./tools";

type Msg = OpenAI.Chat.Completions.ChatCompletionMessageParam;
type ToolCall = OpenAI.Chat.Completions.ChatCompletionMessageFunctionToolCall;
type Emit = (event: "delta" | "draft" | "error" | "done", data: unknown) => void;

const MAX_ITER = 4;

function history(sessionId: string): Msg[] {
  const rows = db.select().from(agentMessages).where(eq(agentMessages.sessionId, sessionId)).orderBy(asc(agentMessages.id)).all();
  const atts = new Map(db.select().from(attachments).where(eq(attachments.agentSessionId, sessionId)).all().map((a) => [a.id, a]));
  const out: Msg[] = [];
  for (const r of rows) {
    if (r.role === "user") {
      const a = r.attachmentId ? atts.get(r.attachmentId) : undefined;
      out.push({ role: "user", content: a ? `${r.content}\n\n[Lampiran diupload: ${a.filename} (${a.kind === "image" ? "gambar" : "dokumen"})]` : r.content });
    } else if (r.role === "assistant") {
      const tool_calls = r.toolCallsJson ? (JSON.parse(r.toolCallsJson) as ToolCall[]) : undefined;
      out.push({ role: "assistant", content: r.content || null, ...(tool_calls ? { tool_calls } : {}) });
    } else if (r.role === "tool") {
      out.push({ role: "tool", tool_call_id: r.toolCallId!, content: r.content });
    }
  }
  return out;
}

export function friendlyError(e: unknown): { error: string; message: string } {
  const err = e as { status?: number; message?: string; code?: string };
  const m = (err.message ?? "").toLowerCase();
  if (err.status === 401) return { error: "provider_auth", message: "API key ditolak provider. Cek di Settings › Provider AI." };
  if (err.status === 404) return { error: "model_not_found", message: "Model tidak ditemukan di provider ini. Pilih model lain." };
  if (err.status === 429) return { error: "rate_limited", message: "Provider membatasi request (rate limit / saldo habis). Coba lagi sebentar atau ganti model." };
  if (m.includes("context") && (m.includes("length") || m.includes("window") || m.includes("too long")))
    return { error: "context_length", message: "Percakapan terlalu panjang untuk model ini. Mulai sesi baru." };
  if (m.includes("tool") || m.includes("function"))
    return { error: "tools_unsupported", message: "Model tidak mendukung tool calling. Pilih model lain di pojok kanan atas." };
  if (m.includes("timeout") || m.includes("timed out")) return { error: "timeout", message: "Provider tidak merespons dalam 60 detik. Coba lagi." };
  return { error: "provider_error", message: `Provider error: ${(err.message ?? "tidak diketahui").slice(0, 200)}` };
}

/** Jalankan satu giliran. Pesan user harus sudah disimpan oleh pemanggil. */
export async function runTurn(sessionId: string, emit: Emit) {
  const s = db.select().from(agentSessions).where(eq(agentSessions.id, sessionId)).get();
  const model = s?.modelId ? db.select().from(models).where(eq(models.id, s.modelId)).get() : undefined;
  const client = s?.providerId ? clientFor(s.providerId) : null;
  if (!s || !model || !client) {
    emit("error", { error: "no_model", message: "Pilih provider dan model dulu di pojok kanan atas." });
    return emit("done", {});
  }

  try {
    for (let i = 0; i < MAX_ITER; i++) {
      const stream = await client.chat.completions.create({
        model: model.modelId,
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...history(sessionId)],
        tools: TOOLS,
        stream: true,
      });

      let text = "";
      const calls: { id: string; name: string; args: string }[] = [];
      for await (const chunk of stream) {
        const d = chunk.choices[0]?.delta;
        if (!d) continue;
        if (d.content) {
          text += d.content;
          emit("delta", { text: d.content });
        }
        for (const tc of d.tool_calls ?? []) {
          const c = (calls[tc.index] ??= { id: "", name: "", args: "" });
          if (tc.id) c.id = tc.id;
          if (tc.function?.name) c.name += tc.function.name;
          if (tc.function?.arguments) c.args += tc.function.arguments;
        }
      }

      const toolCalls: ToolCall[] = calls.filter(Boolean).map((c, idx) => ({
        id: c.id || `call_${Date.now()}_${idx}`,
        type: "function",
        function: { name: c.name, arguments: c.args || "{}" },
      }));

      db.insert(agentMessages)
        .values({ sessionId, role: "assistant", content: text, toolCallsJson: toolCalls.length ? JSON.stringify(toolCalls) : null })
        .run();

      if (!toolCalls.length) return;

      for (const tc of toolCalls) {
        const [result, draft] = runTool(sessionId, tc.function.name, tc.function.arguments);
        db.insert(agentMessages).values({ sessionId, role: "tool", content: result, toolCallId: tc.id }).run();
        if (draft) emit("draft", draft);
      }
    }
    emit("error", { error: "agent_loop_limit", message: "Agent berhenti setelah 4 langkah. Coba perjelas permintaanmu." });
  } catch (e) {
    console.error("[agent]", (e as Error).message);
    emit("error", friendlyError(e));
  } finally {
    db.update(agentSessions).set({ updatedAt: Date.now() }).where(eq(agentSessions.id, sessionId)).run();
    emit("done", {});
  }
}
