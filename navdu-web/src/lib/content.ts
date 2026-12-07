import { getMenu, getPages, type Block, type Page } from "@/lib/cms";
import { localHref, type Lang } from "@/lib/i18n";
import { getNews } from "@/lib/news";

// Kontent admin paneldan (src/lib/cms.ts) yoki zaxira src/content/*.json dan olinadi.
export type { Block, Page };
export { getMenu, getPages };

/** Barcha sahifa yo'llari (prefikssiz, hamma tilda bir xil). */
export const pagePaths = async () => Object.keys(await getPages("uz"));

// Asl saytdagi mavjud bo'lmagan manzillar — eng yaqin sahifaga yo'naltiriladi.
export const ALIASES: Record<string, string> = {
  "/pages/admission": "/pages/admissions",
  "/pages/education": "/pages/education/bachelor",
  "/pages/international": "/pages/international/office",
  "/events": "/news",
};

export const newsList = async (lang: Lang) =>
  (await getNews(lang)).map((n) => ({
    href: n.href,
    title: n.title,
    lead: n.lead,
    date: n.dateLabel,
    tag: n.tag,
    img: n.images[0] ?? null,
  }));

export const facultyList = async (lang: Lang) =>
  Object.entries(await getPages(lang))
    .filter(([k]) => k.startsWith("/faculties/"))
    .map(([path, p]) => ({ path, href: localHref(lang, path), title: p.title, lead: p.lead }));

export async function breadcrumb(lang: Lang, path: string) {
  const pages = await getPages(lang);
  const parts = path.split("/").filter(Boolean);
  const out: { href: string; label: string }[] = [];
  for (let i = 1; i < parts.length; i++) {
    const href = "/" + parts.slice(0, i).join("/");
    const p = pages[href];
    if (p) out.push({ href: localHref(lang, href), label: p.title });
  }
  return out;
}
