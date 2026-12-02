import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePhone, parseManual } from "./phone.ts";

test("U1 normalizePhone", () => {
  assert.equal(normalizePhone("0812-3456-7890"), "6281234567890");
  assert.equal(normalizePhone("+62 812 3456 7890"), "6281234567890");
  assert.equal(normalizePhone("6281234567890"), "6281234567890");
  assert.equal(normalizePhone("812345678901"), "62812345678901");
  assert.equal(normalizePhone("+1 415 555 0100"), "14155550100");
  assert.equal(normalizePhone("12345"), null);
  assert.equal(normalizePhone("abc"), null);
  assert.equal(normalizePhone(""), null);
});

test("U5 parseManual: multi-baris, pipa di pesan, duplikat", () => {
  const r = parseManual(
    [
      "08123456789 | Halo A | pakai pipa",
      "0857-1111-2222 | Halo B,",
      "baris kedua",
      "+628123456789 | duplikat",
      "12 | nomor terlalu pendek",
    ].join("\n"),
  );
  assert.equal(r.items.length, 2);
  assert.equal(r.items[0].message, "Halo A | pakai pipa");
  assert.equal(r.items[1].message, "Halo B,\nbaris kedua");
  assert.deepEqual(r.duplicates, ["628123456789"]);
  assert.deepEqual(r.errors, [{ line: 5, raw: "12", reason: "invalid_phone" }]);
});
