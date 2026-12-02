import type { Settings } from "./settings";

/**
 * Estimasi kasar durasi kampanye: jeda rata-rata × jumlah pesan, dipecah per hari oleh kuota.
 * ponytail: abaikan jam kirim di dalam hari & antrean kampanye lain; cukup untuk teks "±X jam · N hari".
 */
export function estimate(n: number, s: Pick<Settings, "minDelaySec" | "maxDelaySec" | "dailyLimit">, quotaLeftToday: number) {
  const avg = (s.minDelaySec + s.maxDelaySec) / 2;
  const today = Math.max(0, Math.min(n, quotaLeftToday));
  const rest = n - today;
  const days = (today > 0 ? 1 : 0) + Math.ceil(rest / s.dailyLimit);
  const seconds = Math.max(0, n - 1) * avg;
  return { days: Math.max(days, 1), seconds, finishAt: days <= 1 ? Date.now() + seconds * 1000 : null };
}
