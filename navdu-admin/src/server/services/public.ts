/**
 * Public read models for the site (navdu-web `src/lib/cms.ts`). Only published / active content. No auth.
 * Shapes are EXACTLY the site's (shartnoma 3-bo'lim jadvali).
 */
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { navigation, news, pages, programs, settings, uiStrings, type Block, type I18n, type Lang, type PageContent, type PageContentI18n, type SiteContact, type SiteSeo } from "../../db/schema";
import { defaultDeps } from "./deps";
import { publicMenu, type MenuItem } from "./navigation";
import { publicNews, type RawPost } from "./news";
import { publicPrograms, type PublicProgram } from "./programs";
import { settingValue } from "./settings";
import { publicDict } from "./ui-strings";
import type { Db } from "./types";

const db = () => defaultDeps.db();

export const PUBLIC_LANGS: readonly Lang[] = ["uz", "ru", "en"];
/** `?lang=` → Lang (default uz; unknown → uz). */
export const parseLang = (v: string | null | undefined): Lang => (v === "ru" || v === "en" ? v : "uz");

const pick = (v: I18n | null | undefined, lang: Lang) => (v ? (v[lang]?.trim() ? v[lang] : v.uz) : "");

/* ───────── site ───────── */

export type PublicHome = {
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

export type PublicSite = {
  menu: MenuItem[];
  ui: Record<string, string>;
  contact: SiteContact;
  seo: SiteSeo;
  headerPhotos: string[];
  home: PublicHome;
};

/** `GET /api/v1/public/site?lang=` → `{ menu, ui, contact, seo, headerPhotos, home }`. */
export async function publicSite(lang: Lang, d: Db = db()): Promise<PublicSite> {
  const [menu, ui, contact, seo, headerPhotos, home] = await Promise.all([
    publicMenu(lang, d),
    publicDict(lang, d),
    settingValue("site.contact", d),
    settingValue("site.seo", d),
    settingValue("header.photos", d),
    settingValue("home.sections", d),
  ]);
  return {
    menu,
    ui,
    contact,
    seo,
    headerPhotos,
    home: {
      hidden: home.hidden ?? [],
      university: (home.university ?? []).map((x) => ({ value: x.value, unit: x.unit, label: pick(x.label, lang) })),
      campus: (home.campus ?? []).map((x) => ({ value: x.value, unit: pick(x.unit, lang), label: pick(x.label, lang) })),
      useful: home.useful ?? [],
      gallery: (home.gallery ?? []).map((x) => ({ img: x.img, title: pick(x.title, lang), note: pick(x.note, lang) })),
      facultyImages: home.facultyImages ?? {},
      vistaImage: home.vistaImage ?? "",
      finalImage: home.finalImage ?? "",
      newsCount: home.newsCount ?? 6,
    },
  };
}

/* ───────── pages ───────── */

const TEXT_FIELDS = ["title", "lead", "date", "tag", "desc", "html"] as const;

/** published[lang] with empty fields filled from uz; hidden blocks removed (and the `hidden` flag stripped). */
export function resolvePage(content: PageContentI18n, lang: Lang): PageContent {
  const uz = content.uz;
  const cur = content[lang] ?? uz;
  const out: PageContent = { ...uz, ...cur } as PageContent;
  for (const f of TEXT_FIELDS) out[f] = cur?.[f]?.trim() ? cur[f] : (uz?.[f] ?? "");
  out.nav = cur?.nav ?? uz?.nav ?? null;
  const blocks: Block[] | undefined = cur?.blocks?.length ? cur.blocks : uz?.blocks;
  if (blocks)
    out.blocks = blocks
      .filter((b) => !b.hidden)
      .map((b) => {
        const c = { ...b };
        delete c.hidden;
        return c as Block;
      });
  else delete out.blocks;
  const seo = cur?.seo ?? uz?.seo;
  if (seo) out.seo = seo;
  else delete out.seo;
  return out;
}

/** `GET /api/v1/public/pages?lang=` → `Record<path, PageContent>` (status published, sorted by path). */
export async function publicPages(lang: Lang, d: Db = db()): Promise<Record<string, PageContent>> {
  const rows = await d
    .select({ path: pages.path, published: pages.published })
    .from(pages)
    .where(and(eq(pages.status, "published"), isNull(pages.deletedAt), sql`${pages.published} is not null`))
    .orderBy(asc(pages.sortOrder), asc(pages.path));
  const out: Record<string, PageContent> = {};
  for (const r of rows) if (r.published?.uz) out[r.path] = resolvePage(r.published, lang);
  return out;
}

/* ───────── news ───────── */

/** Channel list (code/name/handle) — names/handles of telegram channels from `site.contact.newsChannels` when present. */
export async function publicNewsChannels(d: Db = db()): Promise<{ code: string; name: string; handle: string }[]> {
  const contact = await settingValue("site.contact", d);
  const byHandle = new Map((contact.newsChannels ?? []).map((c) => [c.handle.toLowerCase(), c]));
  const base = [
    { code: "nsu", name: "NDU — Navoiy davlat universiteti", handle: "NavDU_NavSU" },
    { code: "yi", name: "NavDU_YI", handle: "NavDU_YI" },
  ];
  return [
    ...base.map((c) => ({ ...c, name: byHandle.get(c.handle.toLowerCase())?.label || c.name })),
    { code: "admin", name: "Navoiy davlat universiteti", handle: base[0].handle },
  ];
}

/** `GET /api/v1/public/news?lang=` → `{ channels, posts }`. */
export async function publicNewsFeed(lang: Lang, d: Db = db()): Promise<{ channels: { code: string; name: string; handle: string }[]; posts: RawPost[] }> {
  const [channels, posts] = await Promise.all([publicNewsChannels(d), publicNews(lang, d)]);
  return { channels, posts };
}

/** `GET /api/v1/public/programs?lang=` → `{ bachelor, master }`. */
export async function publicProgramList(lang: Lang, d: Db = db()): Promise<{ bachelor: PublicProgram[]; master: PublicProgram[] }> {
  return publicPrograms(lang, d);
}

/* ───────── content stamp ───────── */

const STAMP_SOURCES = [pages.updatedAt, navigation.updatedAt, uiStrings.updatedAt, news.updatedAt, programs.updatedAt, settings.updatedAt];

/** max(updatedAt) across public content tables (deletes bump updatedAt too). ISO string. */
export async function contentStamp(d: Db = db()): Promise<string> {
  const parts = STAMP_SOURCES.map((c) => sql`(select max(${c}) from ${c.table})`);
  const res = await d.execute(sql`select greatest(${sql.join(parts, sql`, `)}) as stamp`);
  const rows = (Array.isArray(res) ? res : (res as { rows: unknown[] }).rows) as { stamp: string | Date | null }[];
  const v = rows[0]?.stamp;
  return v ? new Date(v).toISOString() : new Date(0).toISOString();
}
