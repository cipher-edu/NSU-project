// Zaxira (fallback) tarjimalar: i18n/<til>/*.json — faqat serverda o'qiladi.
// Admin API (src/lib/cms.ts) ishlamasa yoki ADMIN_API_URL bo'sh bo'lsa, kontent shu yerdan olinadi.
// Tarjimasi yo'q yoki bo'sh matn o'zbekcha qoladi.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ui from "../../i18n/units/10-ui.json";
import { localHref, type Dict, type Lang } from "@/lib/i18n";

type Table = Record<string, string>;

function memo<T>(make: (lang: Lang) => T) {
  const seen = new Map<Lang, T>();
  return (lang: Lang) => {
    if (!seen.has(lang)) seen.set(lang, make(lang));
    return seen.get(lang)!;
  };
}

const table = memo((lang) => {
  const out: Table = {};
  const dir = path.join(/* turbopackIgnore: true */ process.cwd(), "i18n", lang);
  if (lang === "uz" || !existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const data = JSON.parse(readFileSync(path.join(dir, f), "utf8")) as Table;
    for (const [id, text] of Object.entries(data)) if (text.trim()) out[id] = text;
  }
  return out;
});

/** Zaxira lug'at: i18n/units/10-ui.json va uning tarjimalari (admin API'siz). */
export const jsonDict = memo((lang) => {
  const tr = table(lang);
  return Object.fromEntries(Object.entries(ui).map(([id, uz]) => [id, tr[id] ?? uz])) as Dict;
});

// scripts/i18n/units.py dagi SKIP bilan bir xil.
const SKIP = new Set(["href", "icon", "image", "src", "type", "align", "email", "phone", "url", "img", "external", "required"]);

const uid = (s: string) => createHash("sha1").update(s).digest("hex").slice(0, 12);

const relink = (lang: Lang, html: string) => html.replace(/href="([^"]*)"/g, (_, h) => `href="${localHref(lang, h)}"`);

/** Kontentni (pages.json, menu.json) manba matn bo'yicha tarjima qiladi va ichki havolalarni tilga moslaydi. */
export function translate<T>(lang: Lang, data: T): T {
  if (lang === "uz") return data;
  const tr = table(lang);
  const walk = (v: unknown, key?: string): unknown => {
    if (Array.isArray(v)) return v.map((c) => walk(c, key));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, c]) => [k, walk(c, k)]));
    if (typeof v !== "string") return v;
    if (key === "href") return localHref(lang, v);
    if (key && SKIP.has(key)) return v;
    return relink(lang, tr[uid(v)] ?? v);
  };
  return walk(data) as T;
}

/**
 * Admin API kontenti allaqachon tarjima qilingan, lekin ichki havolalar prefikssiz saqlanadi:
 * `href` maydonlari va HTML ichidagi `href="..."` joriy tilga moslanadi.
 */
export function localizeLinks<T>(lang: Lang, data: T): T {
  if (lang === "uz") return data;
  const walk = (v: unknown, key?: string): unknown => {
    if (Array.isArray(v)) return v.map((c) => walk(c, key));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, c]) => [k, walk(c, k)]));
    if (typeof v !== "string") return v;
    if (key === "href") return localHref(lang, v);
    if (key && SKIP.has(key)) return v;
    return v.includes("href=") ? relink(lang, v) : v;
  };
  return walk(data) as T;
}

export { memo };
