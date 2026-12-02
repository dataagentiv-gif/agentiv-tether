import { test } from "node:test";
import assert from "node:assert/strict";
import { isInWindow, startOfLocalDay, typingMs } from "./gates.ts";

const wib = (iso: string) => Date.parse(iso + "+07:00");
const tz = "Asia/Jakarta";

test("U2 window 08:00-20:00", () => {
  const s = { windowStart: "08:00", windowEnd: "20:00", timezone: tz };
  assert.equal(isInWindow(wib("2026-12-02T07:59:00"), s), false);
  assert.equal(isInWindow(wib("2026-12-02T08:00:00"), s), true);
  assert.equal(isInWindow(wib("2026-12-02T19:59:00"), s), true);
  assert.equal(isInWindow(wib("2026-12-02T20:00:00"), s), false);
});

test("U3 window lewat tengah malam 20:00-02:00 + 24 jam", () => {
  const s = { windowStart: "20:00", windowEnd: "02:00", timezone: tz };
  assert.equal(isInWindow(wib("2026-12-02T23:00:00"), s), true);
  assert.equal(isInWindow(wib("2026-12-02T03:00:00"), s), false);
  assert.equal(isInWindow(wib("2026-12-02T03:00:00"), { ...s, windowEnd: "20:00" }), true);
});

test("U4 kuota dihitung dari 00:00 lokal", () => {
  const now = wib("2026-12-02T10:00:00");
  const start = startOfLocalDay(now, tz);
  assert.equal(start, wib("2026-12-02T00:00:00"));
  const sent = [wib("2026-12-01T23:59:00"), wib("2026-12-01T23:59:30"), wib("2026-12-01T23:59:59"), wib("2026-12-02T00:00:01"), wib("2026-12-02T09:00:00")];
  const sentToday = sent.filter((t) => t >= start).length;
  assert.equal(100 - sentToday, 98);
});

test("durasi mengetik: min ~2 detik, naik per panjang, maks 8 detik ±20%", () => {
  const mid = () => 0.5; // faktor 1.0
  assert.equal(typingMs("", mid), 2000);
  assert.equal(typingMs("x".repeat(40), mid), 4000);
  assert.equal(typingMs("x".repeat(5000), mid), 8000);
  assert.equal(typingMs("x".repeat(5000), () => 1), 9600); // batas atas acak
  assert.equal(typingMs("", () => 0), 1600); // batas bawah acak
});
