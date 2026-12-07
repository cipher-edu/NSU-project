/** NavDU kontent seedi: sahifalar, menyu, interfeys matnlari, yangiliklar, dasturlar, sozlamalar. */
import { and, eq, isNull, sql } from "drizzle-orm";
import {
  LANGS,
  PROGRAM_LEVELS,
  navigation,
  news,
  pages,
  programs,
  settings,
  uiStrings,
  type I18n,
  type Lang,
  type PageContent,
  type PageContentI18n,
  type ProgramContent,
  type ProgramContentI18n,
  type SettingValues,
} from "../schema";
import type { CliDb } from "./connect";
import { trText, translateContent, type NavduData, type SiteMenuNode, type Table } from "./source";
import { idMap, must, upsert } from "./util";

const SEED_DATE = new Date("2026-12-07T00:00:00Z");

/** UI kalitini 3 tilga yechadi (ru/en: tarjima jadvalidagi `tr[id]`, yo'q bo'lsa ""). */
function uiI18n(d: NavduData, id: string): I18n {
  const uz = d.ui[id];
  if (uz === undefined) throw new Error(`seed: ui kaliti topilmadi: ${id}`);
  return { uz, ru: d.tables.ru[id] ?? "", en: d.tables.en[id] ?? "" };
}

const trFor = (d: NavduData, lang: Exclude<Lang, "uz">): Table => d.tables[lang];

function pageI18n(d: NavduData, p: PageContent): PageContentI18n {
  return { uz: p, ru: translateContent(trFor(d, "ru"), p), en: translateContent(trFor(d, "en"), p) };
}

export async function seedPages(db: CliDb, d: NavduData): Promise<number> {
  const rows = Object.entries(d.pages).map(([path, p], i) => {
    const content = pageI18n(d, p);
    return {
      path,
      status: "published" as const,
      draft: content,
      published: content,
      sortOrder: i,
      publishedAt: SEED_DATE,
    };
  });
  await upsert(db, pages, rows, pages.path, { targetWhere: isNull(pages.deletedAt) });
  // Version 1 nusxasi (tarix/qaytarish uchun). Admin tegmagan (version = 1) sahifalar uchun; qayta seed shu nusxani yangilaydi.
  await db.execute(sql`
    insert into page_versions (page_id, version, content, status, note)
    select p.id, p.version, p.published, 'published', 'seed'
    from pages p
    where p.status = 'published' and p.version = 1 and p.deleted_at is null and p.published is not null
    on conflict (page_id, version) do update
      set content = excluded.content
      where page_versions.status = 'published' and page_versions.note = 'seed'`);
  return rows.length;
}

/** Menyu daraxti. Kalit: ota kaliti + ">" + href (href yo'q bo'lsa "#" + yorliq); takrorlansa "~<tartib>". */
export async function seedNavigation(db: CliDb, d: NavduData): Promise<number> {
  let total = 0;
  const walk = async (nodes: SiteMenuNode[], parentId: string | null, parentKey: string) => {
    const used = new Set<string>();
    const keyed = nodes.map((n, i) => {
      let key = `${parentKey}>${n.href ?? `#${n.label}`}`;
      if (used.has(key)) key = `${key}~${i}`;
      used.add(key);
      return { n, key, i };
    });
    const rows = keyed.map(({ n, key, i }) => ({
      menu: "main" as const,
      key,
      parentId,
      label: { uz: n.label, ru: trText(d.tables.ru, n.label), en: trText(d.tables.en, n.label) },
      href: n.href ?? null,
      external: Boolean(n.external),
      description: n.desc ? { uz: n.desc, ru: trText(d.tables.ru, n.desc), en: trText(d.tables.en, n.desc) } : null,
      photo: null,
      sortOrder: i,
    }));
    total += rows.length;
    await upsert(db, navigation, rows, [navigation.menu, navigation.key], { targetWhere: isNull(navigation.deletedAt) });
    const ids = await idMap(db, navigation.key, navigation.id, and(eq(navigation.menu, "main"), isNull(navigation.deletedAt)));
    for (const { n, key } of keyed) if (n.children?.length) await walk(n.children, must(ids, key, "menyu tuguni"), key);
  };
  await walk(d.menu, null, "");
  return total;
}

export async function seedUiStrings(db: CliDb, d: NavduData): Promise<number> {
  const rows = Object.keys(d.ui).map((key) => ({ key, value: uiI18n(d, key), group: key.split(".")[0] }));
  await upsert(db, uiStrings, rows, uiStrings.key);
  return rows.length;
}

export async function seedNews(db: CliDb, d: NavduData): Promise<number> {
  const empty = (uz: string): I18n => ({ uz, ru: "", en: "" });
  const rows = d.telegram.posts.map((p) => ({
    slug: p.id,
    channel: (p.channel === "nsu" || p.channel === "yi" ? p.channel : "admin") as "nsu" | "yi" | "admin",
    sourceUrl: p.url || null,
    date: new Date(p.date),
    title: empty(p.title ?? ""),
    lead: empty(p.lead ?? ""),
    html: empty(p.html ?? ""),
    tag: p.tag || "Universitet",
    tags: p.tags ?? [],
    images: p.images ?? [],
    video: Boolean(p.video),
    views: String(p.views ?? ""),
    minutes: Number.isFinite(p.minutes) ? Math.max(0, Math.round(p.minutes)) : 1,
    isPublished: true,
  }));
  await upsert(db, news, rows, news.slug, { targetWhere: isNull(news.deletedAt) });
  return rows.length;
}

export async function seedPrograms(db: CliDb, d: NavduData): Promise<number> {
  const strip = (p: ProgramContent): ProgramContent => ({ name: p.name, meta: p.meta, title: p.title, facts: p.facts, sections: p.sections });
  const rows: (typeof programs.$inferInsert)[] = [];
  for (const level of PROGRAM_LEVELS) {
    const byLang = Object.fromEntries(
      LANGS.map((l) => [l, new Map(d.programs[l][level].map((p) => [p.slug, p]))]),
    ) as Record<Lang, Map<string, ProgramContent & { slug: string; code: string }>>;
    d.programs.uz[level].forEach((uz, i) => {
      const data = Object.fromEntries(
        LANGS.map((l) => [l, strip(byLang[l].get(uz.slug) ?? uz)]),
      ) as ProgramContentI18n;
      rows.push({ level, slug: uz.slug, code: uz.code ?? "", data, sortOrder: i, isActive: true });
    });
  }
  await upsert(db, programs, rows, [programs.level, programs.slug], { targetWhere: isNull(programs.deletedAt) });
  return rows.length;
}

/** Sayt kodidagi qattiq yozilgan qiymatlar (navdu-web: lib/site.ts, Header.tsx, HomePage.tsx, data.ts, lib/sections.ts). */
export function settingValues(d: NavduData): SettingValues {
  const channelName = (handle: string) => d.telegram.channels.find((c) => c.handle === handle)?.name ?? handle;
  const newsChannels = ["NavDU_NavSU", "NavDU_YI"].map((handle) => ({ label: channelName(handle), handle, url: `https://t.me/${handle}` }));
  const noUnit: I18n = { uz: "", ru: "", en: "" };
  return {
    "site.contact": {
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
      newsChannels,
    },
    "site.seo": { siteUrl: "https://nsuni.uz", defaultOgImage: null },
    "header.photos": [
      "/img/scene/admin.webp",
      "/img/class.webp",
      "/img/stela.webp",
      "/img/alley.webp",
      "/img/atrium.webp",
      "/img/scene/night.webp",
    ],
    "home.sections": {
      hidden: [],
      university: [
        { value: 19500, unit: "+", label: uiI18n(d, "home.stat.students") },
        { value: 550, unit: "+", label: uiI18n(d, "home.stat.staff") },
        { value: 40, unit: "+", label: uiI18n(d, "home.stat.programs") },
        { value: 7, unit: "", label: uiI18n(d, "home.stat.faculties") },
      ],
      campus: [
        { value: 15, unit: uiI18n(d, "unit.ha"), label: uiI18n(d, "stats.area") },
        { value: 126975, unit: uiI18n(d, "unit.m2"), label: uiI18n(d, "stats.buildings") },
        { value: 66200, unit: uiI18n(d, "unit.m2"), label: uiI18n(d, "stats.green") },
        { value: 7, unit: noUnit, label: uiI18n(d, "stats.faculties") },
        { value: 2460, unit: noUnit, label: uiI18n(d, "stats.dormPlaces") },
        { value: 490, unit: noUnit, label: uiI18n(d, "stats.parking") },
      ],
      useful: [
        { href: "/pages/student-life/accommodation", img: "/img/aerial.webp" },
        { href: "/pages/education/scholarship", img: "/img/stela.webp" },
        { href: "/pages/student-life/library", img: "/img/library.webp" },
      ],
      gallery: (["atrium", "hall", "class", "library", "room", "gym", "pool", "sport"] as const).map((key) => ({
        img: `/img/${key}.webp`,
        title: uiI18n(d, `gallery.${key}`),
        note: uiI18n(d, `gallery.${key}Note`),
      })),
      facultyImages: {
        "/faculties/aniq-fanlar": "/img/class.webp",
        "/faculties/iqtisodiyot": "/img/admin.webp",
        "/faculties/maktabgacha-boshlangich": "/img/blockc.webp",
        "/faculties/sanat-sport": "/img/sport.webp",
        "/faculties/tabiiy-fanlar-tibbiyot": "/img/library.webp",
        "/faculties/tarix": "/img/stela.webp",
        "/faculties/tillar": "/img/hall.webp",
      },
      vistaImage: "/img/scene/aerial.webp",
      finalImage: "/img/scene/blockc.webp",
      newsCount: 5,
    },
    "telegram.notify": { enabled: false, botToken: "", chatId: "" },
  };
}

export async function seedSettings(db: CliDb, d: NavduData): Promise<number> {
  const values = settingValues(d);
  const { "telegram.notify": notify, ...rest } = values;
  await upsert(
    db,
    settings,
    Object.entries(rest).map(([key, value]) => ({ key, value })),
    settings.key,
  );
  // Maxfiy (bot token) — faqat yo'q bo'lsa qo'shiladi, hech qachon ustidan yozilmaydi (hatto --force da ham).
  await db.insert(settings).values({ key: "telegram.notify", value: notify }).onConflictDoNothing({ target: settings.key });
  return Object.keys(values).length;
}
