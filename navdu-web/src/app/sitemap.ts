import type { MetadataRoute } from "next";
import { getSite } from "@/lib/cms";
import { ALIASES, getPages } from "@/lib/content";
import { LANGS, withLang } from "@/lib/i18n";
import { getNews } from "@/lib/news";
import { programParams, programPath } from "@/lib/programs";
import { languages } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 300;

// Yo'naltiriladigan, yashirin va noindex sahifalar xaritaga kirmaydi.
const SKIP = new Set([...Object.keys(ALIASES), "/pages/blocks-demo", "/pages/home-hero", "/", "/news"]);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const slash = process.env.NEXT_PUBLIC_HOME_SLASH ?? "";
  const [{ seo }, pagesUz, pagesRu, pagesEn, news, programs] = await Promise.all([
    getSite("uz"),
    getPages("uz"),
    getPages("ru"),
    getPages("en"),
    getNews("uz"),
    programParams(),
  ]);
  const byLang = { uz: pagesUz, ru: pagesRu, en: pagesEn } as const;
  const SITE_URL = seo.siteUrl;
  const entries: { path: string; lastModified?: string; isPage?: boolean }[] = [
    { path: "/" },
    ...["/news", ...Object.keys(pagesUz).filter((p) => !SKIP.has(p))].map((path) => ({ path, isPage: path !== "/news" })),
    ...programs.map((p) => ({ path: programPath(p.level, p.slug) })),
    ...news.map((n) => ({ path: n.href, lastModified: n.date })),
  ];
  // Statik eksportda manzillar "/" bilan tugaydi (canonical bilan bir xil).
  const end = (url: string) => (url.endsWith("/") ? url : url + slash);
  return entries.flatMap(({ path, lastModified, isPage }) => {
    const allowedLangs = LANGS.filter((l) => !isPage || !byLang[l][path]?.seo?.noindex);
    if (!allowedLangs.length) return [];
    const alt = Object.fromEntries(
      Object.entries(languages(path, SITE_URL))
        .filter(([k]) => k === "x-default" || allowedLangs.includes(k as (typeof LANGS)[number]))
        .map(([k, v]) => [k, end(v)]),
    );
    return allowedLangs.map((l) => ({ url: end(SITE_URL + withLang(l, path)), lastModified, alternates: { languages: alt } }));
  });
}
