import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { agentMessages, agentSessions } from "@/db/schema";
import { body, fail } from "@/lib/api";
import { runTurn } from "@/agent/run";

export const dynamic = "force-dynamic";

// SSE: event delta | draft | error | done (docs/architecture.md §9.3)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await body(req, z.object({ text: z.string().trim().min(1).max(20_000), attachmentId: z.string().nullish() }));
  if (b instanceof Response) return b;
  const s = db.select().from(agentSessions).where(eq(agentSessions.id, id)).get();
  if (!s) return fail(404, "not_found", "Sesi tidak ditemukan.");
  if (s.status !== "active") return fail(409, "session_locked", "Sesi ini sudah selesai. Mulai sesi baru.");

  db.insert(agentMessages).values({ sessionId: id, role: "user", content: b.text, attachmentId: b.attachmentId ?? null }).run();
  if (s.title === "Sesi baru") {
    db.update(agentSessions).set({ title: b.text.replace(/\s+/g, " ").slice(0, 40) }).where(eq(agentSessions.id, id)).run();
  }

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const emit = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true; // client putus; tetap lanjutkan agar hasil tersimpan di DB
        }
        if (event === "done" && !closed) {
          closed = true;
          controller.close();
        }
      };
      await runTurn(id, emit);
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}
