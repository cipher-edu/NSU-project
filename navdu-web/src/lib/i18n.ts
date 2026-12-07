// Tillar va havolalar. Bu fayl brauzerda ham ishlaydi (fayl tizimiga murojaat qilmaydi).
export const LANGS = ["uz", "ru", "en"] as const;
export type Lang = (typeof LANGS)[number];

/** Manzilda prefiks oladigan tillar; o'zbekcha eski manzillarda qoladi. */
export const PREFIXED: Lang[] = ["ru", "en"];

export type UiKey = keyof typeof import("../../i18n/units/10-ui.json");
export type Dict = Record<UiKey, string>;

/** Yo'lga til prefiksini qo'shadi. `path` — prefikssiz yo'l. */
export function withLang(lang: Lang, path: string) {
  if (lang === "uz") return path;
  // Statik eksportda bosh sahifa papka: "/ru/" (next.config.ts).
  if (path === "/" || /^\/[#?]/.test(path)) return `/${lang}${process.env.NEXT_PUBLIC_HOME_SLASH ?? ""}${path.slice(1)}`;
  return `/${lang}${path}`;
}

/** Ichki sahifa havolasini joriy tilga o'tkazadi; tashqi havola, fayl va rasmlar o'zgarmaydi. */
export const localHref = (lang: Lang, href: string) =>
  /^\/(?:$|[#?]|(?:pages|faculties|news|events)(?:[/#?]|$))/.test(href) ? withLang(lang, href) : href;

/** Til prefiksisiz yo'l. */
export const barePath = (pathname: string) => pathname.replace(/^\/(?:ru|en)(?=\/|$)/, "") || "/";

/** "{n} daqiqa" kabi qoliplarni to'ldiradi. */
export const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (m, k) => String(vars[k] ?? m));
