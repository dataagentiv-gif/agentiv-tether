// LLM tiruan (OpenAI-compatible, streaming) untuk rekaman panduan.
// Giliran user → teks singkat + tool call propose_campaign berisi pesan per nomor;
// setelah hasil tool → ringkasan 1 kalimat.
import http from "node:http";

const PORT = Number(process.env.MOCK_LLM_PORT || 3999);

const DRAFT = {
  name: "Follow-up proposal website",
  items: [
    {
      phone: "0812-3456-7890",
      message:
        "Halo Pak Budi, semoga harinya lancar. Mau follow-up proposal website yang saya kirim Senin kemarin. Kalau ada bagian yang mau didiskusikan, kabari saja ya, saya siap bantu.",
    },
    {
      phone: "0857-1111-2222",
      message:
        "Halo Bu Sari! Saya cuma mau cek, proposal website yang saya kirim Senin kemarin sudah sempat dibaca belum? Kalau ada pertanyaan atau revisi, saya senang bantu.",
    },
  ],
};

http
  .createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    if (req.url.endsWith("/models")) {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ data: [{ id: "deepseek-chat" }, { id: "deepseek-reasoner" }] }));
    }
    const j = JSON.parse(body);
    const last = j.messages.at(-1);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    const send = (delta, finish = null) =>
      res.write(`data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", created: 0, model: j.model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const words = async (text) => {
      for (const w of text.split(/(?<= )/)) { send({ content: w }); await sleep(45); }
    };

    if (last.role === "tool") {
      await words("Siap, 2 pesan sudah aku susun dengan sapaan yang beda per orang. Cek tabelnya, edit kalau perlu, lalu klik Konfirmasi & Kirim.");
      send({}, "stop");
    } else {
      await words("Oke, aku buatkan pesan follow-up yang santai dan sopan untuk Pak Budi dan Bu Sari.\n");
      const args = JSON.stringify(DRAFT);
      send({ tool_calls: [{ index: 0, id: "call_demo", type: "function", function: { name: "propose_campaign", arguments: args } }] }, "tool_calls");
    }
    res.end("data: [DONE]\n\n");
  })
  .listen(PORT, () => console.log(`[mock-llm] :${PORT}`));
