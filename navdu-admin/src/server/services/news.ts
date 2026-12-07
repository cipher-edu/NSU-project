/**
 * Yangiliklar (news). Faqat admin orqali yaratiladi (seed — Telegram arxivi). Ruxsat: news.read/create/update/delete.
 * `slug` bo'sh bo'lsa avtomatik: `n-<yyyymmdd>-<rand6>`. `html` sanitize qilinadi. `lead.uz` bo'sh bo'lsa html matnidan,
 * `minutes` berilmasa so'zlar sonidan (200 so'z/daqiqa) hisoblanadi.
 */
import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { news, NEWS_CHANNELS, type I18n, type Lang, type News } from "../../db/schema";
import { ValidationError } from "../http/errors";
import { createCrudService } from "./crud";
import { defaultDeps } from "./deps";
import { i18n, i18nAny, i18nHtml, zHttpsUrl, zPath, zTags, zText } from "./schemas";
import type { Db } from "./types";

const deps = defaultDeps;

const zNewsSlug = z
  .string()
  .trim()
  .max(120)
  .regex(/^$|^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Faqat kichik lotin harflari, raqam va '-'");

const newsBase = z.object({
  slug: zNewsSlug.optional(),
  channel: z.enum(NEWS_CHANNELS).optional(),
  sourceUrl: zHttpsUrl.nullable().optional(),
  date: z.coerce.date().optional(),
  title: i18n(500),
  lead: i18nAny(3000).optional(),
  html: i18nHtml().optional(),
  tag: zText(100).optional(),
  tags: zTags.optional(),
  images: z.array(zPath).max(60).optional(),
  video: z.boolean().optional(),
  views: zText(30).optional(),
  minutes: z.number().int().min(0).max(600).nullable().optional(),
  isPublished: z.boolean().optional(),
  isPinned: z.boolean().optional(),
});

const strip = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

function autoLead(lead: I18n | undefined, html: I18n | undefined): I18n {
  const out: I18n = { uz: lead?.uz ?? "", ru: lead?.ru ?? "", en: lead?.en ?? "" };
  if (!out.uz.trim() && html?.uz) {
    const t = strip(html.uz);
    out.uz = t.length > 200 ? `${t.slice(0, 200).replace(/\s+\S*$/, "")}…` : t;
  }
  return out;
}

const autoMinutes = (html: I18n | undefined) => Math.max(1, Math.ceil(strip(html?.uz ?? "").split(" ").filter(Boolean).length / 200));

function newSlug(date: Date) {
  const d = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent", year: "numeric", month: "2-digit", day: "2-digit" }).format(date).replace(/-/g, "");
  return `n-${d}-${crypto.randomUUID().replace(/-/g, "").slice(0, 6)}`;
}

async function assertSlugFree(tx: Db, slug: string, exceptId?: string) {
  const conds = [eq(news.slug, slug), isNull(news.deletedAt)];
  if (exceptId) conds.push(ne(news.id, exceptId));
  const [dup] = await tx.select({ id: news.id }).from(news).where(and(...conds)).limit(1);
  if (dup) throw new ValidationError("Bu slug band", { slug: "Bunday manzilli yangilik mavjud" });
}

/**
 * CRUD: `list(actor, ListQuery)` (sort: date, createdAt, updatedAt, title; filter: channel, tag, isPublished, isPinned; q: title/lead/slug),
 * `get`, `create(actor, input)`, `update(actor, id, {version, ...})`, `remove`, `restore`, `bulkUpdate`, `bulkRemove`.
 * Input fields: slug?, channel? ("admin" default), sourceUrl?, date? (ISO, default now), title {uz req}, lead?, html?, tag?, tags?,
 * images? (/tg/…, /uploads/…, https), video?, views?, minutes?, isPublished?, isPinned?.
 */
export const newsService = createCrudService({
  table: news,
  entity: "news",
  resource: "news",
  createSchema: newsBase,
  updateSchema: newsBase.partial(),
  sortable: { date: news.date, createdAt: news.createdAt, updatedAt: news.updatedAt, slug: news.slug },
  defaultSort: "-date",
  filterable: { channel: news.channel, tag: news.tag, isPublished: news.isPublished, isPinned: news.isPinned },
  searchable: [news.title, news.lead, news.slug],
  prepareCreate: async (input, { tx }) => {
    const date = input.date ?? new Date();
    const slug = input.slug || newSlug(date);
    await assertSlugFree(tx, slug);
    const html: I18n = input.html ?? { uz: "", ru: "", en: "" };
    return {
      ...input,
      slug,
      date,
      channel: input.channel ?? "admin",
      sourceUrl: input.sourceUrl || null,
      html,
      lead: autoLead(input.lead, html),
      minutes: input.minutes ?? autoMinutes(html),
      tag: input.tag || "Universitet",
    };
  },
  prepareUpdate: async (input, ex, { tx }) => {
    const patch: Partial<typeof news.$inferInsert> = { ...input } as Partial<typeof news.$inferInsert>;
    if (input.slug !== undefined) {
      if (!input.slug) delete patch.slug;
      else if (input.slug !== ex.slug) await assertSlugFree(tx, input.slug, ex.id);
    }
    if (input.sourceUrl !== undefined) patch.sourceUrl = input.sourceUrl || null;
    if (input.lead !== undefined || input.html !== undefined) patch.lead = autoLead(input.lead ?? ex.lead, input.html ?? ex.html);
    if (input.minutes === null) patch.minutes = autoMinutes(input.html ?? ex.html);
    else if (input.html !== undefined && input.minutes === undefined) patch.minutes = autoMinutes(input.html);
    return patch;
  },
  deps,
});

/* ───────── public ───────── */

/** Site `RawPost` (navdu-web telegram.json posts shape). */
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

const pick = (v: I18n | null | undefined, lang: Lang) => (v ? (v[lang]?.trim() ? v[lang] : v.uz) : "");

/** Published posts: pinned first, then date desc; title/lead/html resolved to `lang` (empty → uz). */
export async function publicNews(lang: Lang, db: Db = deps.db()): Promise<RawPost[]> {
  const rows: News[] = await db
    .select()
    .from(news)
    .where(and(eq(news.isPublished, true), isNull(news.deletedAt)))
    .orderBy(desc(news.isPinned), desc(news.date));
  return rows.map((r) => ({
    id: r.slug,
    channel: r.channel,
    url: r.sourceUrl ?? "",
    date: r.date.toISOString(),
    title: pick(r.title, lang),
    lead: pick(r.lead, lang),
    tag: r.tag,
    tags: r.tags ?? [],
    html: pick(r.html, lang),
    images: r.images ?? [],
    video: r.video,
    views: r.views,
    minutes: r.minutes,
  }));
}
