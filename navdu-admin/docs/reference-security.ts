/**
 * Ariza formasi xavfsizligi: IP aniqlash, Origin tekshiruvi, rate-limit,
 * matn tozalash va hujumlarni aniqlash (IDS) + egasiga Telegram ogohlantirish.
 * Faqat server tomonda (nodejs runtime) ishlatiladi.
 */

export const MAX_BODY_BYTES = 8 * 1024;

const MIN = 60_000;
const HOUR = 60 * MIN;

/* ------------------------------------------------------------------ */
/* IP va Origin                                                        */
/* ------------------------------------------------------------------ */

/** Proksi sarlavhalariga faqat TRUST_PROXY=1 bo'lsa ishonamiz (aks holda soxtalashtirish mumkin). */
export function clientIp(req: Request): string {
  if (process.env.TRUST_PROXY === "1") {
    const real = req.headers.get("x-real-ip")?.trim();
    if (real && isIpLike(real)) return real;
    // XFF ning eng o'ngdagi qiymatini bizning proksi qo'shadi; chapdagilarini mijoz yozishi mumkin.
    const xff = req.headers.get("x-forwarded-for");
    const last = xff?.split(",").map((s) => s.trim()).filter(Boolean).pop();
    if (last && isIpLike(last)) return last;
  }
  return "local";
}

function isIpLike(s: string) {
  return s.length <= 45 && /^[0-9a-fA-F.:]+$/.test(s);
}

export function allowedOrigins(): Set<string> {
  const list = ["https://malikarvon.uz", "https://www.malikarvon.uz"];
  const extra = [process.env.NEXT_PUBLIC_SITE_URL, ...(process.env.SITE_ORIGINS ?? "").split(",")];
  for (const raw of extra) {
    const v = raw?.trim();
    if (!v) continue;
    try {
      list.push(new URL(v).origin);
    } catch {
      /* noto'g'ri qiymatni e'tiborsiz qoldiramiz */
    }
  }
  if (process.env.NODE_ENV !== "production") list.push("http://localhost:3000", "http://127.0.0.1:3000");
  return new Set(list);
}

/** Origin bor va ruxsat ro'yxatida yo'q bo'lsa (yoki brauzer cross-site deb belgilasa) — rad etamiz. */
export function originAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin) return allowedOrigins().has(origin);
  return req.headers.get("sec-fetch-site") !== "cross-site";
}

/* ------------------------------------------------------------------ */
/* Matn tozalash                                                       */
/* ------------------------------------------------------------------ */

const INVISIBLE = /[​-‏‪-‮⁦-⁩﻿]/g;
const CONTROL = /[\u0000-\u001F\u007F-\u009F]/g;
const CONTROL_NO_LF = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g;

/** Bir qatorli maydon: boshqaruv, CR/LF/TAB, zero-width va bidi belgilarini olib tashlaydi. */
export function cleanLine(s: string, max = 200): string {
  return s.replace(INVISIBLE, "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Ko'p qatorli izoh: \n saqlanadi, har qator "  | " bilan boshlanadi (soxta qatorlar yasab bo'lmaydi). */
export function quoteBlock(s: string, max = 1000): string {
  return s
    .replace(/\r\n?/g, "\n")
    .replace(INVISIBLE, "")
    .replace(CONTROL_NO_LF, " ")
    .slice(0, max)
    .split("\n")
    .map((l) => `  | ${l.trimEnd()}`)
    .join("\n");
}

/** Log/ogohlantirish uchun namuna: ≤max belgi, boshqaruv/bidi belgilar \uXXXX ko'rinishida. */
export function escapeSample(s: string, max = 120): string {
  const out = s
    .slice(0, max)
    .replace(
      /[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁦-⁩﻿]/g,
      (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
    );
  return out.length > max ? `${out.slice(0, max)}…` : out;
}

/* ------------------------------------------------------------------ */
/* Hujumlarni aniqlash (IDS)                                           */
/* ------------------------------------------------------------------ */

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
  | "Rate-limit";

export type Detection = { kind: AttackKind; field: string; sample: string };

const STRING_FIELDS = ["name", "phone", "packageId", "setId", "masterclass", "date", "message", "website"];
const MULTILINE_FIELDS = new Set(["message"]);

const COMMON: [AttackKind, RegExp][] = [
  ["XSS", /<\s*script|<\s*\/\s*script|javascript\s*:|vbscript\s*:|<\s*iframe|<\s*(img|svg|body|video|audio|object|embed|math|details|input|a|style|link|meta)\b[^>]*\bon[a-z]+\s*=|data\s*:\s*text\/html|document\s*\.\s*cookie|<\s*(object|embed|meta|base)\b|\bon(load|error|click|mouse[a-z]*|focus[a-z]*|blur|key[a-z]*|submit|change|input|toggle|begin|animation[a-z]*|pointer[a-z]*|touch[a-z]*|wheel|scroll|drag[a-z]*)\s*=/i],
  ["SQL injection", /'\s*or\s+'?\w+'?\s*=\s*'?\w+|\bunion\s+(all\s+)?select\b|;\s*(drop|delete|truncate|alter|insert|update)\s+\w+|'\s*;|'\s*--|\/\*.*\*\/|\bsleep\s*\(\s*\d|\bbenchmark\s*\(/i],
  ["Path traversal", /\.\.[\/\\]|%2e%2e|%252e|\.\.%2f|\.\.%5c/i],
  ["Template injection", /\{\{|\$\{|<%|\{%/],
];
/** Bir qatorli maydonlarda qo'shimcha: har qanday HTML teg va har qanday on*= atribut. */
const SINGLE_EXTRA: [AttackKind, RegExp][] = [
  ["XSS", /<\s*[a-z!\/?]|\bon\w+\s*=/i],
  ["SQL injection", /--/],
];
const FORGED_LINE = /^\s*(-{3,}|(ism|telefon|marshrut|sana|izoh|odam soni|master-klass|yangi so[‘'`ʻ]?rov)\s*:)/i;

function safeDecode(s: string) {
  if (!/%[0-9a-f]{2}/i.test(s)) return s;
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function scanString(field: string, v: string): Detection | null {
  const hit = (kind: AttackKind): Detection => ({ kind, field, sample: escapeSample(v) });
  if (/\u0000|%00/.test(v)) return hit("NUL bayt");
  if (/[​-‏‪-‮⁦-⁩]/.test(v)) return hit("Bidi/yashirin belgi");
  const multi = MULTILINE_FIELDS.has(field);
  if (!multi && /[\r\n]|%0[ad]/i.test(v)) return hit("CRLF injection");
  const decoded = safeDecode(v);
  for (const text of decoded === v ? [v] : [v, decoded]) {
    for (const [kind, re] of COMMON) if (re.test(text)) return hit(kind);
    if (!multi) for (const [kind, re] of SINGLE_EXTRA) if (re.test(text)) return hit(kind);
  }
  if (multi && v.split(/\r\n|\r|\n/).some((l) => FORGED_LINE.test(l))) return hit("Soxta ariza qatori");
  return null;
}

/** Xom JSON maydonlarini tekshiradi. Birinchi topilgan hujumni qaytaradi yoki null. */
export function detectAttack(fields: Record<string, unknown>): Detection | null {
  for (const f of [...STRING_FIELDS, "guests"]) {
    const v = fields[f];
    if (v !== null && typeof v === "object") {
      return { kind: "Tur almashtirish", field: f, sample: escapeSample(JSON.stringify(v) ?? "") };
    }
  }
  for (const f of STRING_FIELDS) {
    const v = fields[f];
    if (typeof v === "string") {
      const d = scanString(f, v);
      if (d) return d;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Holat: rate-limit, dublikat, hodisalar, bloklash                    */
/* ------------------------------------------------------------------ */

type State = {
  ipHits: Map<string, number[]>;
  global: number[];
  phones: Map<string, number>;
  incidents: Map<string, number[]>;
  blocked: Map<string, number>;
  alerts: Map<string, { last: number; suppressed: number }>;
  globalAlertAt: number;
  lastPrune: number;
};

const g = globalThis as unknown as { __mkLeadSec?: State };
const S: State = (g.__mkLeadSec ??= {
  ipHits: new Map(),
  global: [],
  phones: new Map(),
  incidents: new Map(),
  blocked: new Map(),
  alerts: new Map(),
  globalAlertAt: 0,
  lastPrune: 0,
});

const IP_WINDOW = MIN;
const IP_MAX = 5;
const GLOBAL_WINDOW = HOUR;
const GLOBAL_MAX = 30;
const DEDUPE_MS = 10 * MIN;
const ALERT_MS = 10 * MIN;
const BLOCK_AFTER = 3;
const BLOCK_MS = HOUR;

function prune(now: number) {
  if (now - S.lastPrune < MIN) return;
  S.lastPrune = now;
  for (const [k, arr] of S.ipHits) if (!arr.some((t) => now - t < IP_WINDOW)) S.ipHits.delete(k);
  for (const [k, t] of S.phones) if (now - t >= DEDUPE_MS) S.phones.delete(k);
  for (const [k, arr] of S.incidents) if (!arr.some((t) => now - t < BLOCK_MS)) S.incidents.delete(k);
  for (const [k, until] of S.blocked) if (until <= now) S.blocked.delete(k);
  for (const [k, a] of S.alerts) if (now - a.last >= ALERT_MS && a.suppressed === 0) S.alerts.delete(k);
  S.global = S.global.filter((t) => now - t < GLOBAL_WINDOW);
}

export function isBlocked(ip: string, now = Date.now()): boolean {
  prune(now);
  const until = S.blocked.get(ip);
  return until !== undefined && until > now;
}

/** "ip" — IP bo'yicha limit oshdi; "global" — umumiy soatlik limit; null — ruxsat. */
export function hitRateLimit(ip: string, now = Date.now()): "ip" | "global" | null {
  prune(now);
  const arr = (S.ipHits.get(ip) ?? []).filter((t) => now - t < IP_WINDOW);
  arr.push(now);
  S.ipHits.set(ip, arr);
  if (arr.length > IP_MAX) return "ip";
  S.global = S.global.filter((t) => now - t < GLOBAL_WINDOW);
  if (S.global.length >= GLOBAL_MAX) return "global";
  S.global.push(now);
  return null;
}

/** Shu telefon 10 daqiqa ichida yuborilgan bo'lsa true (qayta xabar bermaymiz). */
export function isDuplicatePhone(phone: string, now = Date.now()): boolean {
  const prev = S.phones.get(phone);
  S.phones.set(phone, now);
  return prev !== undefined && now - prev < DEDUPE_MS;
}

export type RequestMeta = { ip: string; userAgent: string; origin: string; path: string };

export function requestMeta(req: Request, ip: string): RequestMeta {
  let path = "";
  try {
    path = new URL(req.url).pathname;
  } catch {
    /* */
  }
  return {
    ip,
    userAgent: escapeSample(req.headers.get("user-agent") ?? "", 160),
    origin: escapeSample(req.headers.get("origin") ?? "", 120),
    path: escapeSample(path, 120),
  };
}

function logLine(obj: unknown) {
  // next.config removeConsole production'da console.* ni olib tashlaydi — stderr'ga to'g'ridan-to'g'ri yozamiz.
  const line = `[lead-security] ${JSON.stringify(obj)}\n`;
  if (typeof process !== "undefined" && process.stderr?.write) process.stderr.write(line);
  else console.warn(line);
}

/** Hodisani yozadi, egasiga (throttle bilan) xabar beradi; 3 ta hodisadan keyin IP 1 soatga bloklanadi. */
export async function recordIncident(d: Detection, meta: RequestMeta, countTowardBlock = true): Promise<void> {
  const now = Date.now();
  const incident = {
    time: new Date(now).toISOString(),
    ip: meta.ip,
    kind: d.kind,
    field: d.field,
    sample: escapeSample(d.sample),
    userAgent: meta.userAgent,
    origin: meta.origin,
    path: meta.path,
  };
  logLine(incident);

  if (countTowardBlock) {
    const arr = (S.incidents.get(meta.ip) ?? []).filter((t) => now - t < BLOCK_MS);
    arr.push(now);
    S.incidents.set(meta.ip, arr);
    if (arr.length >= BLOCK_AFTER) S.blocked.set(meta.ip, now + BLOCK_MS);
  }

  const a = S.alerts.get(meta.ip);
  if (a && now - a.last < ALERT_MS) {
    a.suppressed++;
    return;
  }
  const extra = a?.suppressed ? ` (+${a.suppressed} ta oldingi)` : "";
  S.alerts.set(meta.ip, { last: now, suppressed: 0 });

  const blocked = S.blocked.has(meta.ip) ? "\nHolat: IP 1 soatga bloklandi" : "";
  await sendTelegram(
    [
      `⚠️ Hujum aniqlandi — Malik Karvon${extra}`,
      `Turi: ${d.kind}`,
      `IP: ${meta.ip}`,
      `Maydon: ${d.field}`,
      `Namuna: ${incident.sample || "—"}`,
      `Vaqt: ${tashkentTime(now)}`,
      `Brauzer: ${meta.userAgent || "—"}`,
    ].join("\n") + blocked,
  );
}

/** Umumiy soatlik limit oshganda — soatiga bir marta xabar. */
export async function alertGlobalLimit(meta: RequestMeta): Promise<void> {
  const now = Date.now();
  if (now - S.globalAlertAt < HOUR) return;
  S.globalAlertAt = now;
  logLine({ time: new Date(now).toISOString(), kind: "global-rate-limit", ip: meta.ip });
  await sendTelegram(
    `⚠️ Arizalar limiti oshdi — Malik Karvon\nSoatiga ${GLOBAL_MAX} tadan ko‘p so‘rov keldi; qo‘shimchalari rad etilmoqda.\nOxirgi IP: ${meta.ip}\nVaqt: ${tashkentTime(now)}`,
  );
}

function tashkentTime(ms: number) {
  try {
    return new Date(ms).toLocaleString("sv-SE", { timeZone: "Asia/Tashkent" });
  } catch {
    return new Date(ms).toISOString();
  }
}

/** Oddiy matn (parse_mode yo'q). Token/ID faqat env'dan. */
export async function sendTelegram(text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: text.slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Telegram xatosi foydalanuvchiga ta’sir qilmasin
  }
}
