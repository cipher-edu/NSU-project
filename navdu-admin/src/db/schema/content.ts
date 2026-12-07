/** Sayt kontenti: sahifalar, versiyalar, menyu, interfeys matnlari, yangiliklar, ta'lim dasturlari. */
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { editable, i18n, inList, pk, versioned } from "./_shared";
import {
  NAV_MENUS,
  NEWS_CHANNELS,
  PAGE_STATUSES,
  PROGRAM_LEVELS,
  type PageContentI18n,
  type ProgramContentI18n,
} from "./types";

const tz = (name: string) => timestamp(name, { withTimezone: true });

/** Sahifalar. `draft` — tahrirdagi nusxa; `published` — saytda ko'rinadigan (e'lon qilinganda draft dan nusxa). */
export const pages = pgTable(
  "pages",
  {
    id: pk(),
    /** Sayt yo'li: "/", "/pages/about", "/faculties/tarix" ... */
    path: text("path").notNull(),
    status: text("status", { enum: PAGE_STATUSES }).notNull().default("draft"),
    draft: jsonb("draft").$type<PageContentI18n>().notNull(),
    published: jsonb("published").$type<PageContentI18n>(),
    sortOrder: integer("sort_order").notNull().default(0),
    publishedAt: tz("published_at"),
    updatedBy: uuid("updated_by"),
    ...editable,
  },
  (t) => [
    uniqueIndex("pages_path_uq").on(t.path).where(sql`${t.deletedAt} is null`),
    index("pages_status_idx").on(t.status),
    index("pages_sort_idx").on(t.sortOrder),
    index("pages_deleted_idx").on(t.deletedAt).where(sql`${t.deletedAt} is not null`),
    check("pages_status_chk", inList(t.status, PAGE_STATUSES)),
    check("pages_path_chk", sql`${t.path} ~ '^/[a-z0-9/_-]*$'`),
  ],
);

/** Sahifa nusxalari (saqlash/e'lon tarixi, qaytarish uchun). */
export const pageVersions = pgTable(
  "page_versions",
  {
    id: pk(),
    pageId: uuid("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    content: jsonb("content").$type<PageContentI18n>().notNull(),
    status: text("status", { enum: PAGE_STATUSES }).notNull(),
    note: text("note"),
    createdBy: uuid("created_by"),
    createdAt: tz("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("page_versions_page_version_uq").on(t.pageId, t.version),
    check("page_versions_status_chk", inList(t.status, PAGE_STATUSES)),
  ],
);

/** Menyu daraxti. parentId NULL — 1-daraja. `href` NULL — bo'lim sarlavhasi (havolasiz). */
export const navigation = pgTable(
  "navigation",
  {
    id: pk(),
    menu: text("menu", { enum: NAV_MENUS }).notNull().default("main"),
    /** Barqaror kalit (seed upsert uchun). Yangi tugunlar uchun ixtiyoriy noyob qator (masalan uuid). */
    key: text("key").notNull(),
    parentId: uuid("parent_id").references((): AnyPgColumn => navigation.id, { onDelete: "cascade" }),
    label: i18n("label").notNull(),
    href: text("href"),
    external: boolean("external").notNull().default(false),
    description: i18n("description"),
    photo: text("photo"),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    ...editable,
  },
  (t) => [
    uniqueIndex("navigation_menu_key_uq").on(t.menu, t.key).where(sql`${t.deletedAt} is null`),
    index("navigation_parent_idx").on(t.parentId, t.sortOrder),
    index("navigation_deleted_idx").on(t.deletedAt).where(sql`${t.deletedAt} is not null`),
    check("navigation_menu_chk", inList(t.menu, NAV_MENUS)),
  ],
);

/** Interfeys matnlari (sayt `i18n/units/10-ui.json`). `group` — kalitning birinchi qismi. */
export const uiStrings = pgTable(
  "ui_strings",
  {
    key: text("key").primaryKey(),
    value: i18n("value").notNull(),
    group: text("group").notNull(),
    updatedAt: tz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    ...versioned,
  },
  (t) => [index("ui_strings_group_idx").on(t.group)],
);

/** Yangiliklar (faqat admin orqali; seed — Telegram arxivi). */
export const news = pgTable(
  "news",
  {
    id: pk(),
    /** Seed: telegram id ("yi-44174"); yangi: "n-<yyyymmdd>-<rand>". */
    slug: text("slug").notNull(),
    channel: text("channel", { enum: NEWS_CHANNELS }).notNull().default("admin"),
    sourceUrl: text("source_url"),
    date: tz("date").notNull(),
    title: i18n("title").notNull(),
    lead: i18n("lead").notNull(),
    html: i18n("html").notNull(),
    /** O'zbekcha rukn (NEWS_TAGS). */
    tag: text("tag").notNull().default("Universitet"),
    tags: text("tags").array().notNull().default([]),
    images: text("images").array().notNull().default([]),
    video: boolean("video").notNull().default(false),
    views: text("views").notNull().default(""),
    minutes: integer("minutes").notNull().default(1),
    isPublished: boolean("is_published").notNull().default(true),
    isPinned: boolean("is_pinned").notNull().default(false),
    ...editable,
  },
  (t) => [
    uniqueIndex("news_slug_uq").on(t.slug).where(sql`${t.deletedAt} is null`),
    index("news_date_idx").on(t.date),
    index("news_published_idx").on(t.isPublished, t.isPinned, t.date),
    index("news_deleted_idx").on(t.deletedAt).where(sql`${t.deletedAt} is not null`),
    check("news_channel_chk", inList(t.channel, NEWS_CHANNELS)),
    check("news_minutes_chk", sql`${t.minutes} >= 0`),
  ],
);

/** Ta'lim dasturlari. `data` — uch tildagi ProgramContent. */
export const programs = pgTable(
  "programs",
  {
    id: pk(),
    level: text("level", { enum: PROGRAM_LEVELS }).notNull(),
    slug: text("slug").notNull(),
    code: text("code").notNull().default(""),
    data: jsonb("data").$type<ProgramContentI18n>().notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    ...editable,
  },
  (t) => [
    uniqueIndex("programs_level_slug_uq").on(t.level, t.slug).where(sql`${t.deletedAt} is null`),
    index("programs_sort_idx").on(t.level, t.sortOrder),
    index("programs_deleted_idx").on(t.deletedAt).where(sql`${t.deletedAt} is not null`),
    check("programs_level_chk", inList(t.level, PROGRAM_LEVELS)),
    check("programs_slug_chk", sql`${t.slug} ~ '^[a-z0-9-]+$'`),
  ],
);
