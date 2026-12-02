// Cookie sesi: "<exp_unix>.<hmac_sha256(exp_unix) base64url>" — Web Crypto supaya jalan di middleware (edge).

export const COOKIE = "tether_session";
export const MAX_AGE = 60 * 60 * 24 * 30;

const enc = new TextEncoder();

async function hmac(data: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(process.env.APP_SECRET ?? ""), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function signSession() {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  return `${exp}.${await hmac(exp)}`;
}

export async function verifySession(value: string | undefined) {
  if (!value) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const expected = await hmac(exp);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
