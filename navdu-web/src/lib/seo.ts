import type { Metadata } from "next";
import { getDict, getSite, type PageSeo } from "@/lib/cms";
import { LANGS, withLang, type Lang } from "@/lib/i18n";

/** Barcha tillardagi manzillar (hreflang). `path` — prefikssiz yo'l. */
export const languages = (path: string, base = "") => ({
  ...Object.fromEntries(LANGS.map((l) => [l, base + withLang(l, path)])),
  "x-default": base + path,
});

export const alternates = (lang: Lang, path: string): Metadata["alternates"] => ({
  canonical: withLang(lang, path),
  languages: languages(path),
});

export const openGraph = async (lang: Lang) => {
  const site = await getSite(lang);
  return {
    siteName: (await getDict(lang))["site.name"],
    locale: { uz: "uz_UZ", ru: "ru_RU", en: "en_US" }[lang],
    type: "website" as const,
    ...(site.seo.defaultOgImage ? { images: [site.seo.defaultOgImage] } : {}),
  };
};

/** Admin'dagi sahifa SEO maydonlari (title, description, ogImage, noindex) metadataga. */
export function seoMetadata(seo: PageSeo | undefined): Metadata {
  if (!seo) return {};
  const out: Metadata = {};
  if (seo.title?.trim()) out.title = { absolute: seo.title.trim() };
  if (seo.description?.trim()) out.description = seo.description.trim();
  if (seo.noindex) out.robots = { index: false, follow: true };
  return out;
}
