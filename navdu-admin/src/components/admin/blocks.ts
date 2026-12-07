/**
 * Sahifa bloklari reyestri (D2) — navdu-web `src/components/Blocks.tsx` dagi 20 tur bilan AYNAN bir xil.
 * Blok shakli saytdagidek tekis: `{ type, ...props }`, qo'shimcha faqat `id?`, `hidden?`.
 * Har til (uz/ru/en) o'z bloklar ro'yxatiga ega (PageContent.blocks), matnlar oddiy satr.
 *
 * Bu fayl brauzer va serverda ishlaydi (faqat zod + turlar): B2 validatsiyada `blockSchemas` /
 * `zPageContentStrict` ni import qilishi mumkin.
 */
import { z } from "zod";
import type { Block, PageContent } from "@/db/schema/types";

export type { Block, PageContent };
export type Lang = "uz" | "ru" | "en";
export const LANGS: Lang[] = ["uz", "ru", "en"];
export type PageContentI18n = Record<Lang, PageContent>;

/* ───────── Maydon tavsiflari (BlockEditor shu bo'yicha forma chizadi) ───────── */

export type FieldDef =
  | { kind: "text" | "textarea" | "html" | "image" | "href" | "icon"; name: string; label: string; required?: boolean; placeholder?: string; help?: string }
  | { kind: "number"; name: string; label: string; required?: boolean; min?: number; max?: number; help?: string }
  | { kind: "select"; name: string; label: string; options: { value: string; label: string }[]; help?: string }
  /** `{ label, href } | null` (hero.cta, cta.primary/secondary) */
  | { kind: "link"; name: string; label: string; help?: string }
  /** `string[]` (table.headers) */
  | { kind: "strings"; name: string; label: string; itemLabel: string; help?: string }
  /** `string[][]` (table.rows); ustunlar soni `columnsFrom` maydoni uzunligidan */
  | { kind: "matrix"; name: string; label: string; columnsFrom: string; help?: string }
  /** obyektlar ro'yxati (cards, items, people, images, slides, tabs, pages) */
  | { kind: "list"; name: string; label: string; itemLabel: string; item: FieldDef[]; itemSummary?: (it: Record<string, unknown>) => string; help?: string };

export type BlockGroup = "Asosiy" | "Kontent" | "Ro'yxatlar" | "Media" | "Ma'lumotdan";

export type BlockDef = {
  type: string;
  label: string;
  /** Qisqa belgi (palitra va ro'yxat uchun) */
  icon: string;
  group: BlockGroup;
  description: string;
  fields: FieldDef[];
  defaults: () => Record<string, unknown>;
  summary: (b: Record<string, unknown>) => string;
};

/** Blocks.tsx `Icon` — lucide nomlari kebab-case (pages.json dagi barcha + ko'p ishlatiladiganlar). */
export const ICONS = [
  "award", "book-open", "briefcase", "building", "calendar", "check-circle", "clock", "file-text", "flask", "globe",
  "graduation-cap", "handshake", "heart", "languages", "layers", "leaf", "library", "lightbulb", "mail", "microscope",
  "network", "plane", "rocket", "scale", "shield-check", "sprout", "stethoscope", "target", "trophy", "user-check",
  "users", "wallet", "book", "bookmark", "camera", "chart-bar", "compass", "cpu", "flag", "gift", "house", "info",
  "landmark", "laptop", "map-pin", "medal", "megaphone", "monitor", "music-2", "palette", "pen-tool", "phone",
  "school", "search", "settings", "sparkles", "star", "bus", "utensils", "wifi", "dumbbell", "baby", "atom",
] as const;

const s = (v: unknown) => (typeof v === "string" ? v : "");
const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
const strip = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const cut = (t: string, n = 70) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const count = (v: unknown, word: string) => `${arr(v).length} ${word}`;

const heading: FieldDef = { kind: "text", name: "heading", label: "Sarlavha" };
const columns = (opts: number[]): FieldDef => ({ kind: "select", name: "columns", label: "Ustunlar", options: opts.map((n) => ({ value: String(n), label: `${n} ustun` })) });
const iconItems: FieldDef[] = [
  { kind: "icon", name: "icon", label: "Ikonka" },
  { kind: "text", name: "title", label: "Sarlavha", required: true },
  { kind: "textarea", name: "description", label: "Tavsif" },
];

export const BLOCKS: BlockDef[] = [
  {
    type: "hero",
    label: "Hero (sarlavha surati)",
    icon: "★",
    group: "Asosiy",
    description: "Sahifa boshida bo'lsa sahifa sarlavhasi bilan birlashadi: surat, qisqa matn, tugma.",
    fields: [
      { kind: "text", name: "title", label: "Sarlavha", required: true },
      { kind: "textarea", name: "subtitle", label: "Qisqa matn" },
      { kind: "image", name: "image", label: "Surat" },
      { kind: "link", name: "cta", label: "Tugma" },
    ],
    defaults: () => ({ title: "", subtitle: "", image: null, cta: null }),
    summary: (b) => s(b.title),
  },
  {
    type: "text",
    label: "Matn (HTML)",
    icon: "¶",
    group: "Asosiy",
    description: "Formatlangan matn: paragraflar, ro'yxatlar, havolalar.",
    fields: [{ kind: "html", name: "html", label: "Matn", required: true }],
    defaults: () => ({ html: "" }),
    summary: (b) => cut(strip(s(b.html))),
  },
  {
    type: "cta",
    label: "Chaqiriq (CTA)",
    icon: "➜",
    group: "Asosiy",
    description: "Sarlavha, matn va bir-ikki tugma.",
    fields: [heading, { kind: "textarea", name: "body", label: "Matn" }, { kind: "link", name: "primary", label: "Asosiy tugma" }, { kind: "link", name: "secondary", label: "Ikkinchi tugma" }],
    defaults: () => ({ heading: "", body: "", primary: null, secondary: null }),
    summary: (b) => s(b.heading),
  },
  {
    type: "quote",
    label: "Iqtibos",
    icon: "❝",
    group: "Asosiy",
    description: "Katta iqtibos va muallif.",
    fields: [
      { kind: "textarea", name: "quote", label: "Iqtibos", required: true },
      { kind: "text", name: "author", label: "Muallif" },
    ],
    defaults: () => ({ quote: "", author: "" }),
    summary: (b) => cut(s(b.quote)),
  },
  {
    type: "cards",
    label: "Kartalar",
    icon: "▦",
    group: "Ro'yxatlar",
    description: "Surat, sarlavha, tavsif va havolali kartalar to'ri.",
    fields: [
      heading,
      columns([2, 3, 4]),
      {
        kind: "list",
        name: "cards",
        label: "Kartalar",
        itemLabel: "Karta",
        item: [
          { kind: "image", name: "image", label: "Surat" },
          { kind: "text", name: "title", label: "Sarlavha", required: true },
          { kind: "textarea", name: "description", label: "Tavsif" },
          { kind: "href", name: "href", label: "Havola" },
        ],
        itemSummary: (it) => s(it.title),
      },
    ],
    defaults: () => ({ heading: "", columns: 3, cards: [] }),
    summary: (b) => s(b.heading) || count(b.cards, "karta"),
  },
  {
    type: "features",
    label: "Afzalliklar (ikonkali)",
    icon: "✦",
    group: "Ro'yxatlar",
    description: "Ikonka, sarlavha va tavsifdan iborat 3 ustunli ro'yxat.",
    fields: [heading, { kind: "list", name: "items", label: "Elementlar", itemLabel: "Element", item: iconItems, itemSummary: (it) => s(it.title) }],
    defaults: () => ({ heading: "", items: [] }),
    summary: (b) => s(b.heading) || count(b.items, "element"),
  },
  {
    type: "steps",
    label: "Bosqichlar",
    icon: "①",
    group: "Ro'yxatlar",
    description: "Raqamlangan qadamlar (masalan, hujjat topshirish tartibi).",
    fields: [heading, { kind: "list", name: "items", label: "Bosqichlar", itemLabel: "Bosqich", item: iconItems, itemSummary: (it) => s(it.title) }],
    defaults: () => ({ heading: "", items: [] }),
    summary: (b) => s(b.heading) || count(b.items, "bosqich"),
  },
  {
    type: "stats",
    label: "Raqamlar",
    icon: "#",
    group: "Ro'yxatlar",
    description: "Katta raqamlar va izohlar (masalan, \"19 500+ talaba\").",
    fields: [
      { kind: "text", name: "eyebrow", label: "Ustki yorliq" },
      heading,
      { kind: "textarea", name: "description", label: "Tavsif" },
      {
        kind: "list",
        name: "items",
        label: "Raqamlar",
        itemLabel: "Raqam",
        item: [
          { kind: "text", name: "value", label: "Qiymat", required: true, placeholder: "19 500+" },
          { kind: "text", name: "label", label: "Izoh", required: true },
        ],
        itemSummary: (it) => `${s(it.value)} — ${s(it.label)}`,
      },
    ],
    defaults: () => ({ eyebrow: "", heading: "", description: "", items: [] }),
    summary: (b) => s(b.heading) || count(b.items, "raqam"),
  },
  {
    type: "accordion",
    label: "Savol-javob (akkordeon)",
    icon: "≡",
    group: "Ro'yxatlar",
    description: "Ochiladigan savollar; javob HTML.",
    fields: [
      heading,
      {
        kind: "list",
        name: "items",
        label: "Savollar",
        itemLabel: "Savol",
        item: [
          { kind: "text", name: "q", label: "Savol", required: true },
          { kind: "html", name: "html", label: "Javob" },
        ],
        itemSummary: (it) => s(it.q),
      },
    ],
    defaults: () => ({ heading: "", items: [] }),
    summary: (b) => s(b.heading) || count(b.items, "savol"),
  },
  {
    type: "tabs",
    label: "Tablar",
    icon: "⊟",
    group: "Ro'yxatlar",
    description: "Bir nechta tab, har birida HTML matn.",
    fields: [
      heading,
      {
        kind: "list",
        name: "tabs",
        label: "Tablar",
        itemLabel: "Tab",
        item: [
          { kind: "text", name: "label", label: "Tab nomi", required: true },
          { kind: "html", name: "html", label: "Matn" },
        ],
        itemSummary: (it) => s(it.label),
      },
    ],
    defaults: () => ({ heading: "", tabs: [] }),
    summary: (b) => s(b.heading) || count(b.tabs, "tab"),
  },
  {
    type: "table",
    label: "Jadval",
    icon: "▤",
    group: "Ro'yxatlar",
    description: "Ustun sarlavhalari va qatorlar.",
    fields: [
      heading,
      { kind: "strings", name: "headers", label: "Ustun sarlavhalari", itemLabel: "Ustun" },
      { kind: "matrix", name: "rows", label: "Qatorlar", columnsFrom: "headers" },
    ],
    defaults: () => ({ heading: "", headers: ["", ""], rows: [] }),
    summary: (b) => s(b.heading) || `${arr(b.rows).length} qator`,
  },
  {
    type: "people",
    label: "Xodimlar",
    icon: "☺",
    group: "Ro'yxatlar",
    description: "Rahbariyat va xodimlar: surat, ism, lavozim, aloqa.",
    fields: [
      heading,
      columns([1, 2, 3]),
      {
        kind: "list",
        name: "people",
        label: "Xodimlar",
        itemLabel: "Xodim",
        item: [
          { kind: "image", name: "photo", label: "Surat" },
          { kind: "text", name: "name", label: "F.I.Sh.", required: true },
          { kind: "text", name: "position", label: "Lavozim" },
          { kind: "text", name: "phone", label: "Telefon" },
          { kind: "text", name: "email", label: "Email" },
          { kind: "href", name: "href", label: "Batafsil havola" },
        ],
        itemSummary: (it) => s(it.name),
      },
    ],
    defaults: () => ({ heading: "", columns: 2, people: [] }),
    summary: (b) => s(b.heading) || count(b.people, "xodim"),
  },
  {
    type: "pagelist",
    label: "Sahifalar ro'yxati",
    icon: "☰",
    group: "Ro'yxatlar",
    description: "Ichki sahifalarga havolalar (sarlavha, qisqa matn, sana).",
    fields: [
      heading,
      {
        kind: "list",
        name: "pages",
        label: "Sahifalar",
        itemLabel: "Sahifa",
        item: [
          { kind: "href", name: "href", label: "Havola", required: true },
          { kind: "text", name: "title", label: "Sarlavha", required: true },
          { kind: "textarea", name: "excerpt", label: "Qisqa matn" },
          { kind: "text", name: "date", label: "Sana" },
        ],
        itemSummary: (it) => s(it.title),
      },
    ],
    defaults: () => ({ heading: "", pages: [] }),
    summary: (b) => s(b.heading) || count(b.pages, "sahifa"),
  },
  {
    type: "media",
    label: "Surat",
    icon: "▣",
    group: "Media",
    description: "Bitta katta surat va izoh.",
    fields: [
      { kind: "image", name: "src", label: "Surat", required: true },
      { kind: "text", name: "caption", label: "Izoh" },
      { kind: "select", name: "align", label: "Joylashuv", options: [{ value: "center", label: "Markazda" }, { value: "full", label: "To'liq kenglik" }] },
    ],
    defaults: () => ({ src: "", caption: "", align: "center" }),
    summary: (b) => s(b.caption) || s(b.src),
  },
  {
    type: "gallery",
    label: "Galereya",
    icon: "▥",
    group: "Media",
    description: "Suratlar to'ri, izohlar bilan.",
    fields: [
      heading,
      columns([2, 3, 4]),
      {
        kind: "list",
        name: "images",
        label: "Suratlar",
        itemLabel: "Surat",
        item: [
          { kind: "image", name: "src", label: "Surat", required: true },
          { kind: "text", name: "caption", label: "Izoh" },
        ],
        itemSummary: (it) => s(it.caption) || s(it.src),
      },
    ],
    defaults: () => ({ heading: "", columns: 3, images: [] }),
    summary: (b) => s(b.heading) || count(b.images, "surat"),
  },
  {
    type: "slider",
    label: "Slayder",
    icon: "◫",
    group: "Media",
    description: "Gorizontal aylanadigan slaydlar.",
    fields: [
      {
        kind: "list",
        name: "slides",
        label: "Slaydlar",
        itemLabel: "Slayd",
        item: [
          { kind: "image", name: "image", label: "Surat" },
          { kind: "text", name: "title", label: "Sarlavha", required: true },
          { kind: "textarea", name: "subtitle", label: "Qisqa matn" },
          { kind: "text", name: "cta", label: "Tugma matni" },
          { kind: "href", name: "href", label: "Tugma havolasi" },
        ],
        itemSummary: (it) => s(it.title),
      },
    ],
    defaults: () => ({ slides: [] }),
    summary: (b) => count(b.slides, "slayd"),
  },
  {
    type: "file",
    label: "Fayl (yuklab olish)",
    icon: "⇩",
    group: "Media",
    description: "Hujjatga havola. Ketma-ket fayllar saytda bitta ro'yxatga yig'iladi.",
    fields: [
      { kind: "text", name: "title", label: "Nomi", required: true },
      { kind: "href", name: "href", label: "Fayl manzili", required: true, placeholder: "/files/... yoki /uploads/... yoki https://", help: "PDF yoki boshqa hujjat manzili." },
    ],
    defaults: () => ({ title: "", href: "" }),
    summary: (b) => s(b.title),
  },
  {
    type: "form",
    label: "Ariza formasi + xarita",
    icon: "✉",
    group: "Ma'lumotdan",
    description: "Saytdagi ariza formasi (admin \"Arizalar\" bo'limiga tushadi) va kampus xaritasi. Sozlanadigan maydon yo'q.",
    fields: [],
    defaults: () => ({}),
    summary: () => "Ariza formasi",
  },
  {
    type: "programs-bachelor",
    label: "Bakalavriat yo'nalishlari",
    icon: "🎓",
    group: "Ma'lumotdan",
    description: "\"Ta'lim dasturlari\" bo'limidagi bakalavriat ro'yxati (filtrlar bilan).",
    fields: [],
    defaults: () => ({}),
    summary: () => "Dasturlar katalogi",
  },
  {
    type: "programs-master",
    label: "Magistratura yo'nalishlari",
    icon: "🎓",
    group: "Ma'lumotdan",
    description: "\"Ta'lim dasturlari\" bo'limidagi magistratura ro'yxati (filtrlar bilan).",
    fields: [],
    defaults: () => ({}),
    summary: () => "Dasturlar katalogi",
  },
];

export const BLOCK_MAP: Record<string, BlockDef> = Object.fromEntries(BLOCKS.map((b) => [b.type, b]));
export const BLOCK_TYPES = BLOCKS.map((b) => b.type);
export const BLOCK_GROUPS: BlockGroup[] = ["Asosiy", "Ro'yxatlar", "Media", "Ma'lumotdan"];

/* ───────── zod sxemalar (har tur uchun) ───────── */

const req = (label: string) => z.string({ error: `${label} majburiy` }).trim().min(1, `${label} majburiy`);
const opt = z.string().optional().default("");
const hrefRe = /^(\/|#|https?:\/\/|mailto:|tel:)/;
const zHref = (label = "Havola") => z.string().trim().refine((v) => v === "" || hrefRe.test(v), `${label}: '/', '#', 'https://', 'mailto:' yoki 'tel:' bilan boshlansin`);
const zHrefReq = (label = "Havola") => req(label).refine((v) => hrefRe.test(v), `${label}: '/', '#', 'https://', 'mailto:' yoki 'tel:' bilan boshlansin`);
const zImg = z
  .string()
  .trim()
  .refine((v) => v === "" || /^(\/|https:\/\/)/.test(v), "Surat yo'li '/img/…', '/uploads/…' yoki 'https://' bilan boshlansin")
  .nullable()
  .optional();
const zImgReq = req("Surat").refine((v) => /^(\/|https:\/\/)/.test(v), "Surat yo'li '/img/…', '/uploads/…' yoki 'https://' bilan boshlansin");
const zLink = z.object({ label: req("Tugma matni"), href: zHrefReq("Tugma havolasi") }).nullable().optional();
const zCols = z.coerce.number().int().min(1).max(4).optional();
const base = { id: z.string().max(100).optional(), hidden: z.boolean().optional() };
const iconItem = z.looseObject({ icon: z.string().max(60).optional(), title: req("Sarlavha"), description: opt });

export const blockSchemas: Record<string, z.ZodType> = {
  hero: z.looseObject({ ...base, type: z.literal("hero"), title: req("Sarlavha"), subtitle: opt, image: zImg, cta: zLink }),
  text: z.looseObject({ ...base, type: z.literal("text"), html: req("Matn") }),
  cta: z.looseObject({ ...base, type: z.literal("cta"), heading: opt, body: opt, primary: zLink, secondary: zLink }),
  quote: z.looseObject({ ...base, type: z.literal("quote"), quote: req("Iqtibos"), author: opt }),
  cards: z.looseObject({
    ...base,
    type: z.literal("cards"),
    heading: opt,
    columns: zCols,
    cards: z.array(z.looseObject({ image: zImg, title: req("Sarlavha"), description: opt, href: zHref().nullable().optional() })).max(200),
  }),
  features: z.looseObject({ ...base, type: z.literal("features"), heading: opt, items: z.array(iconItem).max(200) }),
  steps: z.looseObject({ ...base, type: z.literal("steps"), heading: opt, items: z.array(iconItem).max(200) }),
  stats: z.looseObject({
    ...base,
    type: z.literal("stats"),
    eyebrow: opt,
    heading: opt,
    description: z.string().nullable().optional(),
    items: z.array(z.looseObject({ value: req("Qiymat"), label: req("Izoh") })).max(50),
  }),
  accordion: z.looseObject({ ...base, type: z.literal("accordion"), heading: opt, items: z.array(z.looseObject({ q: req("Savol"), html: opt })).max(300) }),
  tabs: z.looseObject({ ...base, type: z.literal("tabs"), heading: opt, tabs: z.array(z.looseObject({ label: req("Tab nomi"), html: opt })).min(1, "Kamida bitta tab").max(30) }),
  table: z.looseObject({ ...base, type: z.literal("table"), heading: opt, headers: z.array(z.string()).max(30), rows: z.array(z.array(z.string()).max(30)).max(2000) }),
  people: z.looseObject({
    ...base,
    type: z.literal("people"),
    heading: opt,
    columns: zCols,
    people: z
      .array(z.looseObject({ photo: zImg, name: req("F.I.Sh."), position: opt, phone: z.string().nullable().optional(), email: z.string().nullable().optional(), href: zHref().nullable().optional() }))
      .max(300),
  }),
  pagelist: z.looseObject({
    ...base,
    type: z.literal("pagelist"),
    heading: opt,
    pages: z.array(z.looseObject({ href: zHrefReq(), title: req("Sarlavha"), excerpt: opt, date: opt })).max(300),
  }),
  media: z.looseObject({ ...base, type: z.literal("media"), src: zImgReq, caption: z.string().nullable().optional(), align: z.string().optional() }),
  gallery: z.looseObject({ ...base, type: z.literal("gallery"), heading: opt, columns: zCols, images: z.array(z.looseObject({ src: zImgReq, caption: opt })).max(300) }),
  slider: z.looseObject({
    ...base,
    type: z.literal("slider"),
    slides: z.array(z.looseObject({ image: zImg, title: req("Sarlavha"), subtitle: opt, cta: opt, href: zHref().nullable().optional() })).max(50),
  }),
  file: z.looseObject({ ...base, type: z.literal("file"), title: req("Nomi"), href: zHrefReq("Fayl manzili") }),
  form: z.looseObject({ ...base, type: z.literal("form") }),
  "programs-bachelor": z.looseObject({ ...base, type: z.literal("programs-bachelor") }),
  "programs-master": z.looseObject({ ...base, type: z.literal("programs-master") }),
};

/** Har qanday blok: turi ma'lum bo'lsa — o'sha sxema. */
export const zBlockStrict = z.looseObject({ type: z.string() }).superRefine((b, ctx) => {
  const schema = blockSchemas[b.type];
  if (!schema) return void ctx.addIssue({ code: "custom", message: `Noma'lum blok turi: ${b.type}`, path: ["type"] });
  const r = schema.safeParse(b);
  if (!r.success) for (const i of r.error.issues) ctx.addIssue({ code: "custom", message: i.message, path: i.path });
});

export const zNav = z
  .object({
    title: z.string().max(300),
    items: z.array(z.object({ href: zHrefReq(), label: req("Nomi") })).max(300),
  })
  .nullable();

export const zSeo = z.object({
  title: z.string().max(300).optional(),
  description: z.string().max(1000).optional(),
  ogImage: zImg,
  noindex: z.boolean().optional(),
});

/** Bir tildagi sahifa (qat'iy, muharrir validatsiyasi). Bo'sh ru/en tillar uchun `isEmptyContent` bilan tekshirmang. */
export const zPageContentStrict = z.object({
  title: req("Sarlavha").max(500),
  lead: z.string().max(5000),
  date: z.string().max(100),
  tag: z.string().max(300),
  desc: z.string().max(10000),
  nav: zNav,
  html: z.string(),
  blocks: z.array(zBlockStrict).max(300).optional(),
  seo: zSeo.optional(),
});

/** Blok xatolari: `{ "cards.0.title": "Sarlavha majburiy" }` (yashirin bloklar tekshirilmaydi). */
export function blockErrors(b: Block): Record<string, string> {
  if (b.hidden) return {};
  const schema = blockSchemas[b.type];
  if (!schema) return { type: `Noma'lum blok turi: ${b.type}` };
  const r = schema.safeParse(b);
  if (r.success) return {};
  const out: Record<string, string> = {};
  for (const i of r.error.issues) {
    const k = i.path.join(".") || "_";
    out[k] ??= i.message;
  }
  return out;
}

/* ───────── Yordamchilar ───────── */

export const emptyContent = (): PageContent => ({ title: "", lead: "", date: "", tag: "", desc: "", nav: null, html: "", blocks: [] });

/** Til bo'shmi (tarjima qilinmagan) — saytda uz ko'rsatiladi. */
export const isEmptyContent = (c: PageContent | undefined) =>
  !c || (!c.title?.trim() && !c.lead?.trim() && !c.html?.trim() && !(c.blocks?.length ?? 0) && !c.nav && !c.desc?.trim());

export function newBlockId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : `b${Math.random().toString(36).slice(2, 10)}`;
}

export function newBlock(type: string): Block {
  const def = BLOCK_MAP[type];
  return { type, id: newBlockId(), ...(def ? def.defaults() : {}) };
}

/** Bazadagi kontentni muharrir uchun to'liq shaklga keltiradi (yo'q maydonlar, blok id'lari). */
export function normalizeContent(c: Partial<PageContent> | null | undefined): PageContent {
  const e = emptyContent();
  const src = (c ?? {}) as Partial<PageContent>;
  return {
    ...e,
    ...src,
    title: src.title ?? "",
    lead: src.lead ?? "",
    date: src.date ?? "",
    tag: src.tag ?? "",
    desc: src.desc ?? "",
    html: src.html ?? "",
    nav: src.nav && Array.isArray(src.nav.items) ? { title: src.nav.title ?? "", items: src.nav.items.map((i) => ({ href: i.href ?? "", label: i.label ?? "" })) } : null,
    blocks: (src.blocks ?? []).map((b) => ({ ...b, id: b.id || newBlockId() })),
  };
}

/** Saqlashdan oldin: bo'sh seo maydonlari olib tashlanadi, `columns` son bo'ladi. */
export function cleanContent(c: PageContent): PageContent {
  const out: PageContent = { ...c, blocks: (c.blocks ?? []).map(cleanBlock) };
  if (c.seo) {
    const seo = { ...c.seo };
    if (!seo.title?.trim()) delete seo.title;
    if (!seo.description?.trim()) delete seo.description;
    if (!seo.ogImage) delete seo.ogImage;
    if (!seo.noindex) delete seo.noindex;
    if (Object.keys(seo).length) out.seo = seo;
    else delete out.seo;
  }
  return out;
}

function cleanBlock(b: Block): Block {
  const out: Block = { ...b };
  if (out.columns !== undefined && out.columns !== null && out.columns !== "") out.columns = Number(out.columns);
  if (!out.hidden) delete out.hidden;
  return out;
}
