/**
 * Hujumlarni aniqlash (IDS) — docs/reference-security.ts dan ko'chirilgan va umumlashtirilgan:
 * maydonlar ro'yxati endi chaqiruvchi tomonidan beriladi (ariza, buyurtma va h.k.).
 */
import { escapeSample } from "./sanitize";

export type AttackKind =
  | "XSS"
  | "SQL injection"
  | "Path traversal"
  | "Template injection"
  | "CRLF injection"
  | "Soxta ariza qatori"
  | "NUL bayt"
  | "Bidi/yashirin belgi"
  | "Tur almashtirish"
  | "Katta so‘rov"
  | "Rate-limit"
  | "Bloklangan IP"
  | "Origin";

/**
 * severity: "high" — aniq hujum belgisi (IP blokka hisoblanadi); "low" — shubhali, faqat telemetriya
 * (recordIncident IP blokka hisoblamaydi). IDS — telemetriya; asosiy himoya: parametrli SQL + chiqishda escape.
 */
export type Detection = { kind: AttackKind; field: string; sample: string; severity?: "high" | "low" };

export type DetectOptions = {
  /**
   * Tekshiriladigan matn maydonlari. Berilmasa — barcha yuqori darajadagi string maydonlar.
   * Bu maydonlarga obyekt/massiv kelsa — "Tur almashtirish".
   */
  stringFields?: readonly string[];
  /** Ko'p qatorli maydonlar (\n ruxsat). Standart: message, comment, note. */
  multilineFields?: readonly string[];
  /** Obyekt/massiv bo'lishi kutilgan maydonlar (masalan, buyurtma `items`) — ichidagi stringlar bir qatorli qoidalar bilan tekshiriladi. */
  structuredFields?: readonly string[];
  /** Faqat skalyar (son/boolean) bo'lishi kerak maydonlar — obyekt kelsa "Tur almashtirish". */
  scalarFields?: readonly string[];
};

const DEFAULT_MULTILINE = ["message", "comment", "note"];
const MAX_DEPTH = 4;
const MAX_NODES = 500;

const COMMON: [AttackKind, RegExp][] = [
  [
    "XSS",
    /<\s*script|<\s*\/\s*script|javascript\s*:|vbscript\s*:|<\s*iframe|<\s*(img|svg|body|video|audio|object|embed|math|details|input|a|style|link|meta)\b[^>]{0,500}\bon[a-z]+\s*=|data\s*:\s*text\/html|document\s*\.\s*cookie|<\s*(object|embed|meta|base)\b|\bon(load|error|click|mouse[a-z]*|focus[a-z]*|blur|key[a-z]*|submit|change|input|toggle|begin|animation[a-z]*|pointer[a-z]*|touch[a-z]*|wheel|scroll|drag[a-z]*)\s*=/i,
  ],
  [
    "SQL injection",
    /'\s*or\s+'?\w+'?\s*=\s*'?\w+|\bunion\s+(all\s+)?select\b|;\s*(drop|delete|truncate|alter|insert|update)\s+\w+|'\s*;\s*\w|'\s*--|\/\*.*\*\/|\bsleep\s*\(\s*\d|\bbenchmark\s*\(/i,
  ],
  ["Path traversal", /\.\.[\/\\]/],
  ["Template injection", /\{\{|\$\{|<%|\{%/],
];
/** Bir qatorli maydonlarda qo'shimcha: har qanday HTML teg va har qanday on*= atribut. ("--" qoidasi olib tashlandi — S2-04.) */
const SINGLE_EXTRA: [AttackKind, RegExp][] = [["XSS", /<\s*[a-z!\/?]|\bon[a-z]+\s*=/i]];
/** Faqat aniq hujum belgilari IP blokka hisoblanadi. */
const HIGH: ReadonlySet<AttackKind> = new Set(["XSS", "SQL injection", "Path traversal", "NUL bayt"]);
/** Trojan-source bidi boshqaruvlari (U+202A–202E, U+2066–2069). ZWJ/ZWNJ (emoji) va LRM/RLM ruxsat. */
const BIDI_OVERRIDE = /[\u202A-\u202E\u2066-\u2069]/;

const ENTITIES: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&", sol: "/", bsol: "\\", colon: ":", lpar: "(", rpar: ")", nbsp: " " };

function decodeEntities(s: string): string {
  if (!s.includes("&")) return s;
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});?/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Tekshirish uchun variantlar: asl, NFKC, URL-decode (3 martagacha, barqarorlashguncha), HTML entity. */
export function normalizeForScan(v: string): string[] {
  const out = new Set<string>([v]);
  let cur = v;
  for (let i = 0; i < 3; i++) {
    let next = cur.normalize("NFKC");
    next = decodeEntities(next);
    if (/%[0-9a-f]{2}/i.test(next)) {
      try {
        next = decodeURIComponent(next);
      } catch {
        next = next.replace(/%([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
      }
    }
    if (next === cur) break;
    out.add(next);
    cur = next;
  }
  return [...out];
}

export function scanString(field: string, v: string, multiline = false): Detection | null {
  const hit = (kind: AttackKind): Detection => ({ kind, field, sample: escapeSample(v), severity: HIGH.has(kind) ? "high" : "low" });
  const variants = normalizeForScan(v);
  for (const text of variants) {
    if (text.includes("\u0000")) return hit("NUL bayt");
  }
  if (BIDI_OVERRIDE.test(v)) return hit("Bidi/yashirin belgi");
  if (!multiline && (/[\r\n]/.test(v) || variants.slice(1).some((t) => /[\r\n]/.test(t)))) return hit("CRLF injection");
  for (const text of variants) {
    for (const [kind, re] of COMMON) if (re.test(text)) return hit(kind);
    if (!multiline) for (const [kind, re] of SINGLE_EXTRA) if (re.test(text)) return hit(kind);
  }
  // "Telefon: ..." kabi qatorlar rad etilmaydi (A2-06) — Telegram'da quoteBlock() ularni zararsizlantiradi.
  return null;
}

function scanNested(field: string, v: unknown, depth: number, budget: { n: number }): Detection | null {
  if (--budget.n < 0) return { kind: "Katta so‘rov", field, sample: "", severity: "low" };
  if (typeof v === "string") return scanString(field, v);
  if (v === null || typeof v !== "object") return null;
  if (depth > MAX_DEPTH) return { kind: "Tur almashtirish", field, sample: escapeSample(JSON.stringify(v) ?? ""), severity: "low" };
  const entries = Array.isArray(v) ? v.map((x, i) => [String(i), x] as const) : Object.entries(v);
  for (const [k, x] of entries) {
    const keyHit = scanString(`${field}.key`, k);
    if (keyHit) return keyHit;
    const d = scanNested(`${field}.${k}`, x, depth + 1, budget);
    if (d) return d;
  }
  return null;
}

/** Xom JSON maydonlarini tekshiradi. Birinchi topilgan hujumni qaytaradi yoki null. */
export function detectAttack(fields: Record<string, unknown>, opts: DetectOptions = {}): Detection | null {
  if (fields === null || typeof fields !== "object" || Array.isArray(fields)) {
    return { kind: "Tur almashtirish", field: "(body)", sample: escapeSample(JSON.stringify(fields) ?? ""), severity: "low" };
  }
  const multiline = new Set(opts.multilineFields ?? DEFAULT_MULTILINE);
  const structured = new Set(opts.structuredFields ?? []);
  const stringFields =
    opts.stringFields ?? Object.keys(fields).filter((k) => !structured.has(k) && typeof fields[k] !== "number");

  for (const f of [...stringFields, ...(opts.scalarFields ?? [])]) {
    const v = fields[f];
    if (v !== null && typeof v === "object") {
      return { kind: "Tur almashtirish", field: f, sample: escapeSample(JSON.stringify(v) ?? ""), severity: "low" };
    }
  }
  for (const f of stringFields) {
    const v = fields[f];
    if (typeof v === "string") {
      const d = scanString(f, v, multiline.has(f));
      if (d) return d;
    }
  }
  const budget = { n: MAX_NODES };
  for (const f of structured) {
    const d = scanNested(f, fields[f], 1, budget);
    if (d) return d;
  }
  return null;
}
