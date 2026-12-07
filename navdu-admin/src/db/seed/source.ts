/**
 * Seed manbasi: `SEED_SOURCE_DIR` (standart `../navdu-web`) — faqat o'qiladi.
 *   src/content/pages.json, menu.json, telegram.json, programs/{uz,ru,en}.json
 *   i18n/units/10-ui.json, i18n/{ru,en}/*.json (tarjima jadvallari)
 * Tarjima algoritmi `navdu-web/src/lib/translate.ts` bilan AYNAN bir xil (kalit = sha1(uz).slice(0,12), SKIP kalitlar),
 * FARQI: seed havolalarni (`href` va html ichidagi href="...") o'zgartirmaydi — prefikssiz saqlanadi,
 * tilga moslashni sayt o'zi (`localHref`) qiladi.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { Lang, PageContent, ProgramContent } from "../schema";

export type Table = Record<string, string>;

export type SiteMenuNode = { label: string; href: string | null; external: boolean; desc?: string; children: SiteMenuNode[] };
export type TelegramPost = {
  id: string;
  channel: string;
  url: string;
  date: string;
  title: string;
  lead: string;
  tag: string;
  tags: string[];
  html: string;
  images: string[];
  video: boolean;
  views: string;
  minutes: number;
};
export type TelegramChannel = { code: string; handle: string; name: string };
export type ProgramRaw = ProgramContent & { slug: string; code: string };
export type ProgramsFile = { bachelor: ProgramRaw[]; master: ProgramRaw[] };

export type NavduData = {
  dir: string;
  pages: Record<string, PageContent>;
  menu: SiteMenuNode[];
  telegram: { channels: TelegramChannel[]; posts: TelegramPost[] };
  programs: Record<Lang, ProgramsFile>;
  ui: Table;
  /** Tarjima jadvallari (ru, en): id → matn (bo'sh qatorlar tashlangan). */
  tables: { ru: Table; en: Table };
};

// translate.ts / scripts/i18n/units.py dagi SKIP bilan bir xil.
export const SKIP = new Set(["href", "icon", "image", "src", "type", "align", "email", "phone", "url", "img", "external", "required"]);

export const uid = (s: string) => createHash("sha1").update(s).digest("hex").slice(0, 12);

export function sourceDir(): string {
  return path.resolve(process.cwd(), process.env.SEED_SOURCE_DIR || "../navdu-web");
}

function readJson<T>(dir: string, rel: string): T {
  const file = path.join(dir, rel);
  if (!existsSync(file)) throw new Error(`seed manbasi topilmadi: ${file} (SEED_SOURCE_DIR ni tekshiring)`);
  return JSON.parse(readFileSync(file, "utf8")) as T;
}

/** translate.ts `table(lang)` bilan bir xil: fayllar alifbo tartibida, bo'sh matnlar tashlanadi, keyingisi ustun. */
function loadTable(dir: string, lang: "ru" | "en"): Table {
  const out: Table = {};
  const d = path.join(dir, "i18n", lang);
  if (!existsSync(d)) return out;
  for (const f of readdirSync(d).filter((f) => f.endsWith(".json")).sort()) {
    const data = JSON.parse(readFileSync(path.join(d, f), "utf8")) as Table;
    for (const [id, text] of Object.entries(data)) if (typeof text === "string" && text.trim()) out[id] = text;
  }
  return out;
}

export function loadNavduData(): NavduData {
  const dir = sourceDir();
  return {
    dir,
    pages: readJson(dir, "src/content/pages.json"),
    menu: readJson(dir, "src/content/menu.json"),
    telegram: readJson(dir, "src/content/telegram.json"),
    programs: {
      uz: readJson(dir, "src/content/programs/uz.json"),
      ru: readJson(dir, "src/content/programs/ru.json"),
      en: readJson(dir, "src/content/programs/en.json"),
    },
    ui: readJson(dir, "i18n/units/10-ui.json"),
    tables: { ru: loadTable(dir, "ru"), en: loadTable(dir, "en") },
  };
}

/**
 * Kontentni manba matn bo'yicha tarjima qiladi (translate.ts bilan bir xil), havolalarga TEGMAYDI.
 * Tarjimasi yo'q matn o'zbekcha qoladi.
 */
export function translateContent<T>(tr: Table, data: T): T {
  const walk = (v: unknown, key?: string): unknown => {
    if (Array.isArray(v)) return v.map((c) => walk(c, key));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, c]) => [k, walk(c, k)]));
    if (typeof v !== "string") return v;
    if (key === "href") return v;
    if (key && SKIP.has(key)) return v;
    return tr[uid(v)] ?? v;
  };
  return walk(data) as T;
}

/** Bitta matnning tarjimasi (yo'q bo'lsa ""). Menyu yorliqlari uchun. */
export const trText = (tr: Table, uz: string): string => tr[uid(uz)] ?? "";
