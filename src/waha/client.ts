// docs/architecture.md §7
const BASE = () => (process.env.WAHA_URL || "http://localhost:3001").replace(/\/$/, "");
const SESSION = "default";

export type WahaStatus = "STOPPED" | "STARTING" | "SCAN_QR_CODE" | "WORKING" | "FAILED" | "UNREACHABLE";

export class WahaError extends Error {
  constructor(public code: "waha_error" | "timeout", message: string) {
    super(message);
  }
}

async function call(path: string, init: RequestInit = {}, timeoutMs = 60_000) {
  try {
    const res = await fetch(BASE() + path, {
      ...init,
      headers: { "X-Api-Key": process.env.WAHA_API_KEY ?? "", "Content-Type": "application/json", Accept: "application/json", ...init.headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res;
  } catch (e) {
    const name = (e as Error).name;
    if (name === "TimeoutError" || name === "AbortError") throw new WahaError("timeout", "WAHA tidak merespons");
    throw new WahaError("waha_error", (e as Error).message);
  }
}

async function json(path: string, init?: RequestInit, timeoutMs?: number) {
  const res = await call(path, init, timeoutMs);
  const text = await res.text();
  if (!res.ok) throw new WahaError("waha_error", `${res.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : {};
}

export async function sessionStatus(): Promise<{ status: WahaStatus; me: string | null }> {
  try {
    const res = await call(`/api/sessions/${SESSION}`, {}, 5_000);
    if (res.status === 404) return { status: "STOPPED", me: null };
    if (!res.ok) return { status: "UNREACHABLE", me: null };
    const j = await res.json();
    return { status: j.status, me: j.me?.id ? String(j.me.id).split("@")[0] : null };
  } catch {
    return { status: "UNREACHABLE", me: null };
  }
}

// Endpoint sesi WAHA versi baru: /api/sessions/{name}/{action}
export async function start() {
  const res = await call(`/api/sessions/${SESSION}`, {}, 10_000);
  // sesi belum pernah dibuat -> buat sekaligus start
  if (res.status === 404) {
    await json(`/api/sessions`, { method: "POST", body: JSON.stringify({ name: SESSION, start: true }) }, 15_000);
    return;
  }
  const { status } = res.ok ? await res.json() : { status: "" };
  if (status === "STOPPED") {
    await json(`/api/sessions/${SESSION}/start`, { method: "POST" }, 15_000);
    return;
  }
  // FAILED (mis. QR kedaluwarsa) atau status lain -> restart supaya QR baru keluar.
  // Catatan: POST .../start pada sesi FAILED dibalas 2xx oleh WAHA tapi tidak melakukan apa-apa.
  await restart();
}

export async function logout() {
  await json(`/api/sessions/${SESSION}/logout`, { method: "POST" }, 15_000);
}

export async function restart() {
  await json(`/api/sessions/${SESSION}/restart`, { method: "POST" }, 15_000);
}

export async function qr(): Promise<Response> {
  return call(`/api/${SESSION}/auth/qr?format=image`, { headers: { Accept: "image/png" } }, 10_000);
}

export async function checkExists(phone: string): Promise<boolean> {
  const j = await json(`/api/contacts/check-exists?phone=${encodeURIComponent(phone)}&session=${SESSION}`, {}, 20_000);
  return Boolean(j.numberExists);
}

/** Status "sedang mengetik…" di chat penerima. Gagal = diabaikan (kosmetik, tidak boleh menggagalkan kirim). */
export async function typing(phone: string, on: boolean) {
  try {
    const res = await call(on ? `/api/startTyping` : `/api/stopTyping`, { method: "POST", body: JSON.stringify({ session: SESSION, chatId: `${phone}@c.us` }) }, 10_000);
    if (!res.ok) console.warn(`[waha] ${on ? "startTyping" : "stopTyping"} ${res.status}`);
  } catch {}
}

export type SendFile = { mimetype: string; filename: string; data: string };

/** Kirim teks / gambar / file. Kembalikan ID pesan WAHA. */
export async function send(phone: string, text: string, file?: SendFile & { kind: "image" | "file" }): Promise<string | null> {
  const chatId = `${phone}@c.us`;
  let j: Record<string, unknown>;
  if (!file) {
    j = await json(`/api/sendText`, { method: "POST", body: JSON.stringify({ session: SESSION, chatId, text }) });
  } else {
    const { kind, ...f } = file;
    j = await json(kind === "image" ? `/api/sendImage` : `/api/sendFile`, {
      method: "POST",
      body: JSON.stringify({ session: SESSION, chatId, caption: text, file: f }),
    });
  }
  const id = j.id as { _serialized?: string } | string | undefined;
  const key = j.key as { id?: string } | undefined;
  return (typeof id === "object" ? id?._serialized : id) ?? key?.id ?? null;
}
