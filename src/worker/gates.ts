// docs/architecture.md §10 — tanpa import supaya bisa dites langsung dengan `node --test`.

export type GateSettings = {
  dailyLimit: number;
  windowStart: string; // "HH:MM"
  windowEnd: string;
  timezone: string;
};

/** Jam lokal & tanggal di zona tz. */
export function localParts(ms: number, tz: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    minutes: Number(p.hour) * 60 + Number(p.minute),
    seconds: Number(p.second),
  };
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export function isInWindow(ms: number, s: Pick<GateSettings, "windowStart" | "windowEnd" | "timezone">) {
  const start = toMin(s.windowStart);
  const end = toMin(s.windowEnd);
  if (start === end) return true; // 24 jam
  const m = localParts(ms, s.timezone).minutes;
  return start < end ? m >= start && m < end : m >= start || m < end;
}

/**
 * Lama simulasi mengetik: 2 detik + 1 detik per 20 karakter, maks 8 detik, ±20% acak.
 * `rand` di-inject supaya bisa dites.
 */
export function typingMs(message: string, rand = Math.random) {
  const base = Math.min(8000, 2000 + (message.length / 20) * 1000);
  return Math.round(base * (0.8 + rand() * 0.4));
}

/** Awal hari ini (00:00 lokal tz) dalam unix ms. */
export function startOfLocalDay(ms: number, tz: string) {
  const { minutes, seconds } = localParts(ms, tz);
  const approx = ms - (minutes * 60 + seconds) * 1000 - (ms % 1000);
  // Koreksi DST (zona tanpa DST seperti Asia/Jakarta langsung benar).
  const back = localParts(approx, tz);
  return back.minutes === 0 ? approx : approx - back.minutes * 60_000;
}
