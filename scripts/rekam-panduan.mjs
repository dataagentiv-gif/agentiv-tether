#!/usr/bin/env node
/**
 * Rekam ulang video panduan (public/panduan/*.webm) — pola sama dengan CAPIO.
 *
 *   npm run rekam-panduan            # semua adegan
 *   npm run rekam-panduan manual     # adegan tertentu (urutannya tetap seperti ADEGAN)
 *
 * Yang dijalankan otomatis: WAHA tiruan (:3998), LLM tiruan (:3999), dan `next dev` (:3200)
 * dengan DATA_DIR sementara. Tidak menyentuh container/DB asli maupun WhatsApp asli.
 * Browser: Edge/Chrome terpasang (env BROWSER untuk menimpa path). Butuh ffmpeg di PATH.
 */
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { chromium } from "playwright-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = "http://localhost:3200";
const UKURAN = { width: 1280, height: 800 };
const RAW = path.join(ROOT, "build", "panduan-raw");
const OUT = path.join(ROOT, "public", "panduan");
const PASSWORD = "demo-panduan";
const HMAC = "demo-hmac";

const BROWSER =
  process.env.BROWSER ||
  [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    path.join(os.homedir(), "AppData/Local/Google/Chrome/Application/chrome.exe"),
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find((p) => fs.existsSync(p));

// Headless tidak menggambar kursor; tanpa ini penonton tidak tahu apa yang diklik.
const KURSOR = `
addEventListener('DOMContentLoaded', () => {
  const c = document.createElement('div');
  c.style.cssText = 'position:fixed;z-index:2147483647;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;' +
    'background:rgba(52,232,176,.35);border:2px solid #34E8B0;pointer-events:none;transition:transform .12s;left:-50px;top:-50px';
  document.body.append(c);
  addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
  addEventListener('mousedown', () => c.style.transform = 'scale(.6)', true);
  addEventListener('mouseup', () => c.style.transform = '', true);
});
try { localStorage.setItem('tether-panduan-dilihat', '1'); } catch {}
`;

class Layar {
  constructor(page) { this.page = page; }
  jeda(d = 0.8) { return this.page.waitForTimeout(d * 1000); }
  async arah(target) {
    const loc = (typeof target === "string" ? this.page.locator(target) : target).first();
    await loc.scrollIntoViewIfNeeded();
    const b = await loc.boundingBox();
    await this.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 25 });
    await this.jeda(0.35);
    return loc;
  }
  async klik(target, d = 0.9) { await (await this.arah(target)).click(); await this.jeda(d); }
  async ketik(target, teks, d = 0.6) {
    const loc = await this.arah(target);
    await loc.click();
    await loc.pressSequentially(teks, { delay: 28 });
    await this.jeda(d);
  }
}

// ---------- adegan ----------
const role = (page, r, name) => page.getByRole(r, { name, exact: true });

const ADEGAN = {
  async whatsapp(L, p) {
    await p.goto(`${APP}/settings?tab=whatsapp`);
    await L.jeda(1.5);
    await L.klik(role(p, "button", "Mulai sesi"), 2.5);
    await p.getByAltText("QR WhatsApp").waitFor();
    await L.arah(p.getByAltText("QR WhatsApp"));
    await L.jeda(3);
    await fetch("http://localhost:3998/mock/connect", { method: "POST" }); // = user scan dari HP
    await p.getByText("Terhubung", { exact: true }).waitFor({ timeout: 15000 });
    await L.jeda(2.5);
  },

  async provider(L, p) {
    await p.goto(`${APP}/settings?tab=provider`);
    await L.jeda(1.2);
    await L.klik(role(p, "button", "Tambah provider"));
    await L.arah(p.locator("#preset"));
    await p.locator("#preset").selectOption("DeepSeek");
    await L.jeda(0.8);
    await L.ketik(p.locator("#pk"), "sk-demo-1234567890abcdef");
    await L.klik(role(p, "button", "Simpan"), 1.5);
    await L.ketik(p.getByPlaceholder("ID model, mis. deepseek/deepseek-chat"), "deepseek-chat", 0.4);
    await L.klik(role(p, "button", "Tambah model manual"), 2.5);
  },

  async pengiriman(L, p) {
    await p.goto(`${APP}/settings?tab=pengiriman`);
    await L.jeda(1.2);
    const kuota = p.locator("#dl");
    await L.arah(kuota);
    await kuota.fill("");
    await kuota.pressSequentially("150", { delay: 80 });
    await L.jeda(0.6);
    await L.arah(p.locator("#min"));
    await L.arah(p.locator("#max"));
    await L.arah(p.locator("#ws"));
    await L.arah(p.locator("#we"));
    await L.klik(p.getByRole("switch"), 0.6);
    await L.klik(p.getByRole("switch"), 0.6);
    await L.klik(role(p, "button", "Simpan"), 2.5);
  },

  async manual(L, p) {
    await p.goto(`${APP}/manual`);
    await L.jeda(1.2);
    const ta = p.locator("textarea").first();
    await L.ketik(ta, "0812-3456-7890 | Halo Pak Budi, mau follow-up proposal website yang kemarin ya.\n");
    await ta.pressSequentially("0857-1111-2222 | Halo Bu Sari, ada promo akhir tahun, cek gambar ini ya.", { delay: 22 });
    await L.jeda(0.6);
    await L.arah(p.getByText(/Lampiran \(opsional\)/));
    await p.locator('input[type="file"]').setInputFiles(path.join(RAW, "promo.jpg"));
    await L.jeda(2);
    await L.klik(role(p, "button", "Lanjut ke konfirmasi"), 1.5);
    await L.arah(p.getByText("Konfirmasi kampanye"));
    await L.jeda(1.5);
    await L.klik(role(p, "button", "Konfirmasi & Kirim"), 1);
    await L.klik(p.getByRole("alertdialog").getByRole("button", { name: "Kirim", exact: true }), 3);
  },

  async kampanye(L, p) {
    await p.goto(`${APP}/campaigns`);
    await L.jeda(1.5);
    await L.klik(p.locator("a[href^='/campaigns/']").first(), 2);
    // badge "Selesai" juga dipakai sesi agent di sidebar → cari hanya di konten utama
    await p.locator("main").getByText("Selesai", { exact: true }).first().waitFor({ timeout: 90000 });
    await L.arah(p.getByText("Diterima ✓✓").first());
    await L.jeda(3);
  },

  async agent(L, p) {
    await p.goto(`${APP}/agent`);
    await L.jeda(1.2);
    await L.klik(p.getByRole("button", { name: /Sesi baru/ }).first(), 2);
    await L.klik(p.getByRole("button", { name: /\// }).filter({ hasText: /deepseek|pilih model/i }).first(), 0.8);
    await L.klik(role(p, "button", "deepseek-chat"), 1.2);
    await L.ketik(
      p.getByPlaceholder("Tempel nomor & tulis pesan…"),
      "Follow up 2 client soal proposal website Senin kemarin, santai tapi sopan: Pak Budi 0812-3456-7890, Bu Sari 0857-1111-2222",
      0.4,
    );
    await p.keyboard.press("Enter");
    // tunggu balasan selesai streaming + draft dimuat ulang dari DB (tabel dipasang ulang saat itu)
    await p.getByText("lalu klik Konfirmasi & Kirim.").waitFor({ timeout: 30000 });
    await p.getByPlaceholder("Tempel nomor & tulis pesan…").and(p.locator(":not([disabled])")).waitFor();
    await L.jeda(3);
    await L.klik(role(p, "button", "Konfirmasi & Kirim"), 1);
    await L.klik(p.getByRole("alertdialog").getByRole("button", { name: "Kirim", exact: true }), 2);
    await p.getByText("Laporan kampanye selesai").waitFor({ timeout: 120000 });
    await L.arah(p.getByText("Laporan kampanye selesai"));
    await L.jeda(3.5);
  },
};

// ---------- infrastruktur ----------
const procs = [];
function jalankan(cmd, args, env) {
  const c = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32" });
  c.stdout.on("data", (d) => process.env.DEBUG && process.stdout.write(d));
  c.stderr.on("data", (d) => process.env.DEBUG && process.stderr.write(d));
  procs.push(c);
  return c;
}
function hentikan() {
  for (const c of procs) {
    try {
      if (process.platform === "win32") execFileSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
      else c.kill("SIGTERM");
    } catch {}
  }
}
async function tunggu(url, ms = 120000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    try { if ((await fetch(url)).status < 500) return; } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Timeout menunggu ${url}`);
}
async function api(cookie, method, p, json) {
  const r = await fetch(APP + p, { method, headers: { "Content-Type": "application/json", cookie }, body: json && JSON.stringify(json) });
  if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${await r.text()}`);
  return r.json();
}

async function main(pilih) {
  if (!BROWSER) throw new Error("Browser tidak ditemukan. Set env BROWSER ke path msedge/chrome.");
  fs.mkdirSync(RAW, { recursive: true });
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "tether-panduan-"));

  // Lampiran contoh untuk adegan manual.
  await sharp({ create: { width: 900, height: 600, channels: 3, background: "#0FB886" } })
    .composite([{ input: Buffer.from(`<svg width="900" height="600"><text x="450" y="320" font-size="88" font-family="sans-serif" font-weight="700" fill="#fff" text-anchor="middle">PROMO 20%</text></svg>`) }])
    .jpeg().toFile(path.join(RAW, "promo.jpg"));

  jalankan("node", ["scripts/demo/mock-waha.mjs"], { WAHA_HOOK_HMAC_KEY: HMAC, APP_URL: APP });
  jalankan("node", ["scripts/demo/mock-llm.mjs"], {});
  jalankan("npx", ["next", "dev", "-p", "3200"], {
    DATA_DIR: data, WAHA_URL: "http://localhost:3998", WAHA_API_KEY: "demo", WAHA_HOOK_HMAC_KEY: HMAC,
    APP_SECRET: "demo-secret-untuk-rekaman-panduan-0123456789", APP_PASSWORD: "",
  });
  console.log("menunggu app…");
  await tunggu(`${APP}/login`);

  // Login + ganti password (banner "masih 123456" tidak ikut terekam) + jeda pendek supaya video ringkas.
  let r = await fetch(`${APP}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: "123456" }) });
  const cookie = r.headers.get("set-cookie").split(";")[0];
  await api(cookie, "PUT", "/api/settings/password", { current: "123456", next: PASSWORD });
  await api(cookie, "PUT", "/api/settings", { dailyLimit: 100, minDelaySec: 5, maxDelaySec: 8, windowStart: "00:00", windowEnd: "00:00", timezone: "Asia/Jakarta", typingEnabled: true });

  const browser = await chromium.launch({ executablePath: BROWSER, headless: true });
  // Pemanasan: kompilasi tiap halaman dev server sebelum direkam.
  {
    const ctx = await browser.newContext({ viewport: UKURAN });
    await ctx.addCookies([{ name: cookie.split("=")[0], value: cookie.split("=").slice(1).join("="), url: APP }]);
    const p = await ctx.newPage();
    for (const u of ["/", "/settings?tab=whatsapp", "/manual", "/campaigns", "/agent", "/panduan"]) await p.goto(APP + u).catch(() => {});
    await ctx.close();
  }

  const urutan = Object.keys(ADEGAN).filter((n) => !pilih.length || pilih.includes(n));
  for (const nama of urutan) {
    // Persiapan state antar adegan.
    if (nama !== "whatsapp" && pilih.length && !urutan.includes("whatsapp")) await fetch("http://localhost:3998/mock/connect", { method: "POST" });
    if (nama === "agent") {
      let prov = (await api(cookie, "GET", "/api/providers")).find((x) => x.name === "DeepSeek");
      if (!prov) prov = await api(cookie, "POST", "/api/providers", { name: "DeepSeek", baseUrl: "http://localhost:3999/v1", apiKey: "demo" });
      await api(cookie, "PUT", `/api/providers/${prov.id}`, { baseUrl: "http://localhost:3999/v1" }); // arahkan ke LLM tiruan
      if (!prov.models.some((m) => m.modelId === "deepseek-chat")) await api(cookie, "POST", `/api/providers/${prov.id}/models`, { modelId: "deepseek-chat" });
    }
    if (nama === "kampanye" && !urutan.includes("manual")) {
      await api(cookie, "POST", "/api/campaigns", { source: "manual", items: [{ phone: "081234567890", message: "Halo Pak Budi" }, { phone: "085711112222", message: "Halo Bu Sari" }] });
    }

    console.log(`rekam: ${nama}`);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rekam-"));
    const ctx = await browser.newContext({ viewport: UKURAN, recordVideo: { dir: tmp, size: UKURAN }, locale: "id-ID", colorScheme: "dark" });
    await ctx.addCookies([{ name: cookie.split("=")[0], value: cookie.split("=").slice(1).join("="), url: APP }]);
    await ctx.addInitScript(KURSOR);
    const page = await ctx.newPage();
    try {
      await ADEGAN[nama](new Layar(page), page);
    } finally {
      const video = page.video();
      await ctx.close();
      fs.renameSync(await video.path(), path.join(RAW, `${nama}.webm`));
    }
    // Kecilkan: VP9, tanpa audio, lebar 1024.
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(RAW, `${nama}.webm`), "-an", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "42", "-row-mt", "1", "-vf", "scale=1024:-2", path.join(OUT, `${nama}.webm`)]);
    console.log(`  → public/panduan/${nama}.webm (${(fs.statSync(path.join(OUT, `${nama}.webm`)).size / 1024).toFixed(0)} KB)`);
  }
  await browser.close();
}

process.on("SIGINT", () => { hentikan(); process.exit(130); });
main(process.argv.slice(2))
  .then(() => { hentikan(); process.exit(0); })
  .catch((e) => { console.error(e); hentikan(); process.exit(1); });
