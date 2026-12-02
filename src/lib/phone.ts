// docs/architecture.md §6 — tanpa import supaya bisa dites langsung dengan `node --test`.

export function normalizePhone(raw: string): string | null {
  const s = raw.trim();
  const plus = s.startsWith("+");
  let d = s.replace(/\D/g, "");
  if (!d) return null;
  if (!plus) {
    if (d.startsWith("0")) d = "62" + d.slice(1);
    else if (d.startsWith("8")) d = "62" + d;
  }
  if (d.length < 10 || d.length > 15) return null;
  return d;
}

export type ParsedItem = { phone: string; message: string };
export type ParseError = { line: number; raw: string; reason: "invalid_phone" | "empty_message" };

// Baris baru dimulai bila diawali "<sesuatu yang mirip nomor> |". Selain itu = lanjutan pesan.
const LINE_START = /^\s*\+?\d[\d\s\-().]*\|/;

export function parseManual(raw: string): { items: ParsedItem[]; errors: ParseError[]; duplicates: string[] } {
  const blocks: { line: number; phoneRaw: string; msg: string[] }[] = [];
  const errors: ParseError[] = [];
  raw.split(/\r?\n/).forEach((text, i) => {
    if (LINE_START.test(text)) {
      const at = text.indexOf("|");
      blocks.push({ line: i + 1, phoneRaw: text.slice(0, at), msg: [text.slice(at + 1).trim()] });
    } else if (blocks.length) {
      blocks[blocks.length - 1].msg.push(text);
    } else if (text.trim()) {
      errors.push({ line: i + 1, raw: text.trim(), reason: "invalid_phone" });
    }
  });

  const items: ParsedItem[] = [];
  const duplicates: string[] = [];
  const seen = new Set<string>();
  for (const b of blocks) {
    const phone = normalizePhone(b.phoneRaw);
    const message = b.msg.join("\n").trim();
    if (!phone) { errors.push({ line: b.line, raw: b.phoneRaw.trim(), reason: "invalid_phone" }); continue; }
    if (!message) { errors.push({ line: b.line, raw: b.phoneRaw.trim(), reason: "empty_message" }); continue; }
    if (seen.has(phone)) { duplicates.push(phone); continue; }
    seen.add(phone);
    items.push({ phone, message });
  }
  return { items, errors, duplicates };
}

/** Normalisasi + dedupe list item (dipakai server untuk POST /api/campaigns dan tool agent). */
export function cleanItems(input: { phone: string; message: string }[]) {
  const items: ParsedItem[] = [];
  const invalid: { phone: string; reason: string }[] = [];
  let duplicatesRemoved = 0;
  const seen = new Set<string>();
  for (const it of input) {
    const phone = normalizePhone(it.phone);
    const message = it.message.trim();
    if (!phone) { invalid.push({ phone: it.phone, reason: "invalid_phone" }); continue; }
    if (!message) { invalid.push({ phone: it.phone, reason: "empty_message" }); continue; }
    if (seen.has(phone)) { duplicatesRemoved++; continue; }
    seen.add(phone);
    items.push({ phone, message });
  }
  return { items, invalid, duplicatesRemoved };
}
