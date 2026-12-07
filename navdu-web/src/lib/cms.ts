// Admin panel API (navdu-admin, /api/v1/public/*) bilan ishlash qatlami. Faqat serverda ishlaydi.
//
// - Manzil: ADMIN_API_URL (server ichidan, masalan http://admin:3100). Bo'sh bo'lsa — API umuman chaqirilmaydi.
// - Kesh: fetch `next: { tags: ["cms"], revalidate: 300 }` + jarayon ichidagi qisqa xotira (bitta render
//   ichida takroriy so'rovlar va 2 MB dan katta javoblar — dasturlar — uchun). /api/revalidate ikkalasini ham tozalaydi.
// - 5 soniya timeout. API ishlamasa, xato javob bersa yoki env bo'sh bo'lsa — src/content/*.json va i18n/**
//   dagi hozirgi kontent (zaxira) ishlatiladi. Shu sababli `next build` (Docker, STATIC_EXPORT=1) API'siz o'tadi.
import menuJson from "@/content/menu.json";
import pagesJson from "@/content/pages.json";
import enPrograms from "@/content/programs/en.json";
import ruPrograms from "@/content/programs/ru.json";
import uzPrograms from "@/content/programs/uz.json";
import telegramJson from "@/content/telegram.json";
import type { Dict, Lang, UiKey } from "@/lib/i18n";
import { jsonDict, localizeLinks, memo, translate } from "@/lib/translate";

// ─── Turlar (admin API bilan bir xil shakl) ───────────────────────────────────

export type Block = { type: string; id?: string; hidden?: boolean; [key: string]: unknown };

export type PageSeo = { title?: string; description?: string; ogImage?: string | null; noindex?: boolean };

export type Page = {
  title: string;
  lead: string;
  date: string;
  tag: string;
  desc: string;
  nav: { title: string; items: { href: string; label: string }[] } | null;
  html: string;
  blocks?: Block[];
  seo?: PageSeo;
};

export type MenuItem = {
  label: string;
  href: string | null;
  external: boolean;
  desc?: string;
  children: MenuItem[];
};

export type Contact = {
  phone: string;
  tel: string;
  email: string;
  admission: string;
  apply: string;
  socials: { label: string; href: string }[];
  newsChannels: { label: string; handle: string; url: string }[];
};

export type SiteSeo = { siteUrl: string; defaultOgImage: string | null };

/** Bosh sahifa bo'limlari (`home.sections`), joriy tilga yechilgan. */
export type HomeData = {
  hidden: string[];
  university: { value: number; unit: string; label: string }[];
  campus: { value: number; unit: string; label: string }[];
  useful: { href: string; img: string }[];
  gallery: { img: string; title: string; note: string }[];
  facultyImages: Record<string, string>;
  vistaImage: string;
  finalImage: string;
  newsCount: number;
};

export type SiteData = { menu: MenuItem[]; t: Dict; contact: Contact; seo: SiteSeo; headerPhotos: string[]; home: HomeData };

export type RawPost = {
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
export type NewsData = { channels: { code: string; name: string; handle: string }[]; posts: RawPost[] };

export type Program = {
  slug: string;
  code: string;
  name: string;
  meta: string;
  title: string;
  facts: string[][];
  sections: { id: string; title: string; html: string }[];
};
export type ProgramsData = { bachelor: Program[]; master: Program[] };

// ─── Zaxira qiymatlar (admin API'gacha kodda turgan qiymatlar) ─────────────────

export const FALLBACK_SITE_URL = "https://nsuni.uz";

export const FALLBACK_CONTACT: Contact = {
  phone: "+998 (79) 223-77-89",
  tel: "+998792237789",
  email: "info@nsu.uz",
  admission: "admission@nsu.uz",
  apply: "/#ariza",
  socials: [
    { label: "Telegram", href: "https://t.me/nsu_uz" },
    { label: "Instagram", href: "https://instagram.com/nsu.uz" },
    { label: "Facebook", href: "https://facebook.com/nsu.uz" },
    { label: "YouTube", href: "https://youtube.com/@nsu_uz" },
  ],
  newsChannels: [
    { label: "@NavDU_NavSU", handle: "NavDU_NavSU", url: "https://t.me/NavDU_NavSU" },
    { label: "@NavDU_YI", handle: "NavDU_YI", url: "https://t.me/NavDU_YI" },
  ],
};

/** Header: top-level menyu bo'limlari suratlari (menu.json tartibida). */
export const FALLBACK_HEADER_PHOTOS = [
  "/img/scene/admin.webp",
  "/img/class.webp",
  "/img/stela.webp",
  "/img/alley.webp",
  "/img/atrium.webp",
  "/img/scene/night.webp",
];

/** Har bir fakultet uchun mavzuga mos kampus surati. */
export const FALLBACK_FACULTY_IMG: Record<string, string> = {
  "/faculties/aniq-fanlar": "/img/class.webp",
  "/faculties/iqtisodiyot": "/img/admin.webp",
  "/faculties/maktabgacha-boshlangich": "/img/blockc.webp",
  "/faculties/sanat-sport": "/img/sport.webp",
  "/faculties/tabiiy-fanlar-tibbiyot": "/img/library.webp",
  "/faculties/tarix": "/img/stela.webp",
  "/faculties/tillar": "/img/hall.webp",
};

// Ko'rsatkichlar nsuz.uz saytidagi "Universitet raqamlarda" blokidan.
const UNIVERSITY: { value: number; unit: string; label: UiKey }[] = [
  { value: 19500, unit: "+", label: "home.stat.students" },
  { value: 550, unit: "+", label: "home.stat.staff" },
  { value: 40, unit: "+", label: "home.stat.programs" },
  { value: 7, unit: "", label: "home.stat.faculties" },
];

// "Navoiy_Univer_09.01.2026" loyiha konsepsiyasidan.
const CAMPUS: { value: number; unit: UiKey | ""; label: UiKey }[] = [
  { value: 15, unit: "unit.ha", label: "stats.area" },
  { value: 126975, unit: "unit.m2", label: "stats.buildings" },
  { value: 66200, unit: "unit.m2", label: "stats.green" },
  { value: 7, unit: "", label: "stats.faculties" },
  { value: 2460, unit: "", label: "stats.dormPlaces" },
  { value: 490, unit: "", label: "stats.parking" },
];

const USEFUL = [
  { href: "/pages/student-life/accommodation", img: "/img/aerial.webp" },
  { href: "/pages/education/scholarship", img: "/img/stela.webp" },
  { href: "/pages/student-life/library", img: "/img/library.webp" },
];

const GALLERY = (["atrium", "hall", "class", "library", "room", "gym", "pool", "sport"] as const).map((key) => ({
  img: `/img/${key}.webp`,
  title: `gallery.${key}` as UiKey,
  note: `gallery.${key}Note` as UiKey,
}));

function fallbackHome(t: Dict): HomeData {
  return {
    hidden: [],
    university: UNIVERSITY.map((u) => ({ value: u.value, unit: u.unit, label: t[u.label] })),
    campus: CAMPUS.map((s) => ({ value: s.value, unit: s.unit ? t[s.unit] : "", label: t[s.label] })),
    useful: USEFUL,
    gallery: GALLERY.map((g) => ({ img: g.img, title: t[g.title], note: t[g.note] })),
    facultyImages: FALLBACK_FACULTY_IMG,
    vistaImage: "/img/scene/aerial.webp",
    finalImage: "/img/scene/blockc.webp",
    newsCount: 5,
  };
}

const fallbackSite = memo(
  (lang): SiteData => {
    const t = jsonDict(lang);
    return {
      menu: translate(lang, menuJson as MenuItem[]),
      t,
      contact: FALLBACK_CONTACT,
      seo: { siteUrl: FALLBACK_SITE_URL, defaultOgImage: null },
      headerPhotos: FALLBACK_HEADER_PHOTOS,
      home: fallbackHome(t),
    };
  },
);

const fallbackPages = memo((lang) => translate(lang, pagesJson as unknown as Record<string, Page>));

const fallbackNews: NewsData = { channels: telegramJson.channels, posts: telegramJson.posts as RawPost[] };

const FALLBACK_PROGRAMS: Record<Lang, ProgramsData> = { uz: uzPrograms, ru: ruPrograms, en: enPrograms };

// ─── API chaqiruvi ────────────────────────────────────────────────────────────

const TTL_OK = 60_000;
const TTL_FAIL = 15_000;
const TIMEOUT = 5_000;

type Entry = { at: number; ttl: number; value: Promise<unknown> };
// globalThis'da: route handler (/api/revalidate) va sahifalar alohida bundle'larda bo'lsa ham bitta xotira.
const g = globalThis as typeof globalThis & { __navduCmsStore?: Map<string, Entry> };
const store = (g.__navduCmsStore ??= new Map<string, Entry>());

/** /api/revalidate chaqiradi: keyingi render API'dan yangi ma'lumot oladi. */
export function clearCmsMemory() {
  store.clear();
}

export const cmsEnabled = () => !!(process.env.ADMIN_API_URL ?? "").trim();

async function request(path: string): Promise<unknown> {
  const base = (process.env.ADMIN_API_URL ?? "").trim().replace(/\/+$/, "");
  if (!base) return null;
  try {
    const res = await fetch(`${base}/api/v1/public/${path}`, {
      headers: { accept: "application/json" },
      next: { tags: ["cms"], revalidate: 300 },
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { data?: unknown };
    return json?.data ?? null;
  } catch (e) {
    console.warn(`[cms] ${path}: ${e instanceof Error ? e.message : e} — zaxira JSON ishlatiladi`);
    return null;
  }
}

/** Jarayon xotirasida qisqa muddat saqlanadigan so'rov; xato (null) qisqaroq saqlanadi. */
function cached(path: string): Promise<unknown> {
  if (!cmsEnabled()) return Promise.resolve(null);
  const now = Date.now();
  const hit = store.get(path);
  if (hit && now - hit.at < hit.ttl) return hit.value;
  const entry: Entry = { at: now, ttl: TTL_OK, value: Promise.resolve(null) };
  entry.value = request(path).then((v) => {
    if (v == null) entry.ttl = TTL_FAIL;
    return v;
  });
  store.set(path, entry);
  return entry.value;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
const nonEmpty = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

// ─── Ommaviy funksiyalar ──────────────────────────────────────────────────────

function mergeContact(v: unknown): Contact {
  if (!isObj(v)) return FALLBACK_CONTACT;
  const f = FALLBACK_CONTACT;
  return {
    phone: str(v.phone, f.phone),
    tel: str(v.tel, f.tel),
    email: str(v.email, f.email),
    admission: str(v.admission, f.admission),
    apply: nonEmpty(v.apply) ? v.apply : f.apply,
    socials: Array.isArray(v.socials) ? (v.socials as Contact["socials"]).filter((s) => isObj(s) && nonEmpty(s.href)) : f.socials,
    newsChannels: Array.isArray(v.newsChannels) ? (v.newsChannels as Contact["newsChannels"]).filter((c) => isObj(c) && nonEmpty(c.url)) : f.newsChannels,
  };
}

function mergeHome(v: unknown, f: HomeData): HomeData {
  if (!isObj(v)) return f;
  const arr = <T,>(x: unknown, d: T[]): T[] => (Array.isArray(x) ? (x as T[]) : d);
  return {
    hidden: arr<string>(v.hidden, f.hidden),
    university: arr(v.university, f.university),
    campus: arr(v.campus, f.campus),
    useful: arr<HomeData["useful"][number]>(v.useful, f.useful).filter((u) => isObj(u) && nonEmpty(u.href)),
    gallery: arr<HomeData["gallery"][number]>(v.gallery, f.gallery).filter((g) => isObj(g) && nonEmpty(g.img)),
    facultyImages: isObj(v.facultyImages) ? { ...f.facultyImages, ...(v.facultyImages as Record<string, string>) } : f.facultyImages,
    vistaImage: nonEmpty(v.vistaImage) ? v.vistaImage : f.vistaImage,
    finalImage: nonEmpty(v.finalImage) ? v.finalImage : f.finalImage,
    newsCount: typeof v.newsCount === "number" && v.newsCount >= 0 ? Math.floor(v.newsCount) : f.newsCount,
  };
}

/** Menyu, interfeys matnlari, aloqa, SEO, header suratlari va bosh sahifa sozlamalari. */
export async function getSite(lang: Lang): Promise<SiteData> {
  const fb = fallbackSite(lang);
  const data = await cached(`site?lang=${lang}`);
  if (!isObj(data)) return fb;
  // Lug'atda bo'sh/yo'q kalitlar zaxira matn bilan to'ldiriladi (yangi kalitlar ham ishlaydi).
  const ui = isObj(data.ui) ? Object.fromEntries(Object.entries(data.ui).filter(([, v]) => nonEmpty(v))) : {};
  const t = { ...fb.t, ...ui } as Dict;
  const seo = isObj(data.seo) ? data.seo : {};
  return {
    menu: Array.isArray(data.menu) && data.menu.length ? localizeLinks(lang, data.menu as MenuItem[]) : fb.menu,
    t,
    contact: mergeContact(data.contact),
    seo: {
      siteUrl: nonEmpty(seo.siteUrl) ? seo.siteUrl.replace(/\/+$/, "") : FALLBACK_SITE_URL,
      defaultOgImage: nonEmpty(seo.defaultOgImage) ? seo.defaultOgImage : null,
    },
    headerPhotos: Array.isArray(data.headerPhotos) && data.headerPhotos.length ? (data.headerPhotos as string[]) : fb.headerPhotos,
    home: mergeHome(data.home, fallbackHome(t)),
  };
}

export const getDict = async (lang: Lang) => (await getSite(lang)).t;
export const getMenu = async (lang: Lang) => (await getSite(lang)).menu;

/** Barcha e'lon qilingan sahifalar: `Record<prefikssiz yo'l, Page>`; ichki havolalar joriy tilga moslangan. */
export async function getPages(lang: Lang): Promise<Record<string, Page>> {
  const data = await cached(`pages?lang=${lang}`);
  if (!isObj(data) || !Object.keys(data).length) return fallbackPages(lang);
  const out: Record<string, Page> = {};
  for (const [path, p] of Object.entries(data)) {
    if (!isObj(p) || !path.startsWith("/")) continue;
    const page = p as unknown as Page;
    out[path] = localizeLinks(lang, {
      ...page,
      title: str(page.title, ""),
      lead: str(page.lead, ""),
      date: str(page.date, ""),
      tag: str(page.tag, ""),
      desc: str(page.desc, ""),
      html: str(page.html, ""),
      nav: isObj(page.nav) && Array.isArray(page.nav.items) ? page.nav : null,
      blocks: Array.isArray(page.blocks) ? page.blocks.filter((b) => isObj(b) && typeof b.type === "string" && !b.hidden) : [],
    });
  }
  return out;
}

/** Yangiliklar (Telegram arxivi + admin'da yozilganlar): `telegram.json` shaklida. */
export async function getNewsData(lang: Lang): Promise<NewsData> {
  const data = await cached(`news?lang=${lang}`);
  if (!isObj(data) || !Array.isArray(data.posts)) return fallbackNews;
  return {
    channels: Array.isArray(data.channels) ? (data.channels as NewsData["channels"]) : fallbackNews.channels,
    posts: (data.posts as RawPost[])
      .filter((p) => isObj(p) && p.id != null)
      .map((p) => ({
        ...p,
        id: String(p.id),
        url: str(p.url, ""),
        title: str(p.title, ""),
        lead: str(p.lead, ""),
        tag: str(p.tag, ""),
        html: str(p.html, ""),
        tags: Array.isArray(p.tags) ? p.tags : [],
        images: Array.isArray(p.images) ? p.images : [],
        views: p.views == null ? "" : String(p.views),
        minutes: typeof p.minutes === "number" ? p.minutes : 1,
        video: !!p.video,
      })),
  };
}

/** Ta'lim dasturlari (bakalavriat, magistratura). */
export async function getProgramsData(lang: Lang): Promise<ProgramsData> {
  const data = await cached(`programs?lang=${lang}`);
  if (!isObj(data) || !Array.isArray(data.bachelor) || !Array.isArray(data.master)) return FALLBACK_PROGRAMS[lang];
  return { bachelor: data.bachelor as Program[], master: data.master as Program[] };
}
