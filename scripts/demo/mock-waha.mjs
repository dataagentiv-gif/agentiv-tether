// WAHA tiruan untuk rekaman panduan. Tidak pernah menyentuh WhatsApp asli.
// Status awal STOPPED → start/restart → SCAN_QR_CODE → POST /mock/connect → WORKING.
// Setiap kirim dibalas ID, lalu webhook message.ack=2 (✓✓) ber-HMAC ke app.
import http from "node:http";
import crypto from "node:crypto";
import sharp from "sharp";

const PORT = Number(process.env.MOCK_WAHA_PORT || 3998);
const APP = process.env.APP_URL || "http://localhost:3200";
const HMAC = process.env.WAHA_HOOK_HMAC_KEY || "demo-hmac";

let status = "STOPPED";
let n = 0;

// QR palsu: modul acak 29x29 + tiga penanda sudut, cukup meyakinkan untuk video.
async function fakeQr() {
  const N = 29, s = 8, size = N * s;
  const finder = (x, y) => `<rect x="${x * s}" y="${y * s}" width="${7 * s}" height="${7 * s}" fill="#000"/><rect x="${(x + 1) * s}" y="${(y + 1) * s}" width="${5 * s}" height="${5 * s}" fill="#fff"/><rect x="${(x + 2) * s}" y="${(y + 2) * s}" width="${3 * s}" height="${3 * s}" fill="#000"/>`;
  let cells = "";
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const inFinder = (x < 8 && y < 8) || (x > N - 9 && y < 8) || (x < 8 && y > N - 9);
      if (!inFinder && crypto.randomInt(2)) cells += `<rect x="${x * s}" y="${y * s}" width="${s}" height="${s}"/>`;
    }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size + 32}" height="${size + 32}"><rect width="100%" height="100%" fill="#fff"/><g transform="translate(16 16)">${cells}${finder(0, 0)}${finder(N - 7, 0)}${finder(0, N - 7)}</g></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function ack(id) {
  const body = JSON.stringify({ event: "message.ack", session: "default", payload: { id, ack: 2, ackName: "DEVICE" } });
  const sig = crypto.createHmac("sha512", HMAC).update(body).digest("hex");
  await fetch(`${APP}/api/waha/webhook`, { method: "POST", headers: { "Content-Type": "application/json", "X-Webhook-Hmac": sig }, body }).catch(() => {});
}

http
  .createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const url = new URL(req.url, "http://x");
    const p = url.pathname;
    const json = (o, code = 200) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(o));
    };

    if (p === "/mock/connect") { status = "WORKING"; return json({ status }); }
    if (p === "/api/sessions/default" && req.method === "GET")
      return json({ name: "default", status, me: status === "WORKING" ? { id: "6281100000000@c.us" } : null });
    if (/^\/api\/sessions(\/default\/(start|restart))?$/.test(p) && req.method === "POST") {
      status = "SCAN_QR_CODE"; // langsung tampilkan QR supaya video tidak menunggu
      return json({ name: "default", status });
    }
    if (p === "/api/sessions/default/logout") { status = "STOPPED"; return json({ status }); }
    if (p === "/api/default/auth/qr") {
      res.writeHead(200, { "Content-Type": "image/png" });
      return res.end(await fakeQr());
    }
    if (p === "/api/contacts/check-exists") return json({ numberExists: true });
    if (p === "/api/startTyping" || p === "/api/stopTyping") return json({}, 201);
    if (p.startsWith("/api/send")) {
      const id = `true_${JSON.parse(body).chatId}_DEMO${++n}`;
      json({ id: { _serialized: id } }, 201);
      setTimeout(() => ack(id), 1500);
      return;
    }
    json({ message: "not found" }, 404);
  })
  .listen(PORT, () => console.log(`[mock-waha] :${PORT}`));
