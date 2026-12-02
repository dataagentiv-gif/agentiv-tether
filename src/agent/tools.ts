// docs/architecture.md §9.2
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import type OpenAI from "openai";
import { db } from "@/db/client";
import { agentSessions, attachments } from "@/db/schema";
import { cleanItems } from "@/lib/phone";

export const TOOLS: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "propose_campaign",
      description:
        "Tampilkan daftar nomor + pesan final ke user untuk dikonfirmasi. Panggil HANYA setelah semua pesan siap. Setiap pemanggilan menggantikan draft sebelumnya.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Nama kampanye singkat" },
          items: {
            type: "array",
            minItems: 1,
            maxItems: 500,
            items: {
              type: "object",
              properties: {
                phone: { type: "string" },
                message: { type: "string", minLength: 1, maxLength: 4000 },
              },
              required: ["phone", "message"],
            },
          },
        },
        required: ["items"],
      },
    },
  },
];

const Args = z.object({
  name: z.string().optional(),
  items: z.array(z.object({ phone: z.coerce.string(), message: z.string() })).min(1).max(500),
});

export type Draft = {
  name: string;
  attachmentId: string | null;
  items: { phone: string; message: string }[];
  invalid: { phone: string; reason: string }[];
};

/** Jalankan tool. Kembalikan [hasil untuk LLM, draft untuk UI (null kalau gagal)]. */
export function runTool(sessionId: string, name: string, rawArgs: string): [string, Draft | null] {
  if (name !== "propose_campaign") return [JSON.stringify({ ok: false, error: `tool ${name} tidak dikenal` }), null];
  let parsed: z.infer<typeof Args>;
  try {
    parsed = Args.parse(JSON.parse(rawArgs || "{}"));
  } catch (e) {
    return [JSON.stringify({ ok: false, error: "argumen tidak valid: " + (e as Error).message.slice(0, 300) }), null];
  }
  const { items, invalid, duplicatesRemoved } = cleanItems(parsed.items);
  if (!items.length) return [JSON.stringify({ ok: false, error: "tidak ada nomor valid", invalid }), null];

  const att = db
    .select({ id: attachments.id })
    .from(attachments)
    .where(and(eq(attachments.agentSessionId, sessionId)))
    .orderBy(desc(attachments.createdAt))
    .get();

  const draft: Draft = { name: parsed.name?.trim() || "", attachmentId: att?.id ?? null, items, invalid };
  db.update(agentSessions).set({ draftJson: JSON.stringify(draft), updatedAt: Date.now() }).where(eq(agentSessions.id, sessionId)).run();

  return [
    JSON.stringify({
      ok: true,
      valid: items.length,
      invalid,
      duplicatesRemoved,
      attachment: att ? "ada (ikut terkirim)" : "tidak ada",
      note: "Draft sudah tampil di layar user untuk dikonfirmasi. Jangan ulangi isi pesan, cukup ringkas singkat.",
    }),
    draft,
  ];
}
