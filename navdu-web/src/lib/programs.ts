// Ta'lim dasturlari: admin paneldan (src/lib/cms.ts), zaxira — src/content/programs/<til>.json. Faqat serverda o'qiladi.
import { getProgramsData, type Program } from "@/lib/cms";
import type { Lang } from "@/lib/i18n";

export type { Program };

export const LEVELS = ["bachelor", "master"] as const;
export type Level = (typeof LEVELS)[number];

export const programs = async (lang: Lang, level: Level) => (await getProgramsData(lang))[level];
export const findProgram = async (lang: Lang, level: string, slug: string) =>
  LEVELS.includes(level as Level) ? (await programs(lang, level as Level)).find((p) => p.slug === slug) : undefined;

/** Prefikssiz yo'llar: hamma tilda bir xil. */
export const programPath = (level: Level, slug: string) => `/pages/education/${level}/${slug}`;
export const programPdf = (lang: Lang, level: Level, slug: string) => `/files/programs/${lang}/${level}-${slug}.pdf`;
export const programParams = async () => {
  const data = await getProgramsData("uz");
  return LEVELS.flatMap((level) => data[level].map((p) => ({ level, slug: p.slug })));
};

/** Soha: yo‘nalish kodining dastlabki uch raqami (601xxxxx -> "01", 606xxxxx -> "06", 610xxxxx -> "10"). Kodi bo‘sh bitta dastur (jismoniy madaniyat) ta’lim sohasida. */
const field = (code: string) => (/^[67]10/.test(code) ? "10" : /^[67]0[1-9]/.test(code) ? `0${code[2]}` : "01");

const strip = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** "Ta’lim dasturi va o‘quv fanlari" bo‘limidagi jadval va ro‘yxatlardan fan nomlari. */
function subjects(p: Program) {
  const cells = p.sections[1]?.html.match(/<(td|li)\b[^>]*>[\s\S]*?<\/\1>/g) ?? [];
  return [...new Set(cells.map(strip).filter((c) => c.length > 3 && c.length < 140 && /\p{L}{4}/u.test(c) && !/^\p{Lu}+\d+$/u.test(c)))];
}

/** Mahalliy talabalar uchun yillik to‘lov (so‘m); hujjatda summa bo‘lmasa null. */
function fee(p: Program) {
  const s = p.sections.find((x) => /to‘lov|tuition|fee|стоимост|оплат|контракт/i.test(x.title));
  const m = s && strip(s.html).match(/(\d{1,3}(?:[ ,.  ]\d{3})+)\s*(?:so‘m|UZS|сум)/);
  return m ? Number(m[1].replace(/\D/g, "")) : null;
}

export type CatalogItem = { slug: string; code: string; name: string; meta: string; field: string; years: number; fee: number | null; subjects: string[] };

export const catalog = async (lang: Lang, level: Level): Promise<CatalogItem[]> =>
  (await programs(lang, level)).map((p) => ({
    slug: p.slug,
    code: p.code,
    name: p.name,
    meta: p.meta,
    field: field(p.code),
    years: Number(p.meta.match(/^\d/)?.[0] ?? p.facts.map(([, v]) => v.match(/^(\d) (?:yil|год|лет|year)/)?.[1]).find(Boolean) ?? 0),
    fee: fee(p),
    subjects: subjects(p),
  }));
