/**
 * Umumiy turlar (egasi: B1). B2/D1/D2 shu yerdan import qiladi: `import type { PageContent } from "@/db/schema"`.
 * Kontent shakllari sayt (`../navdu-web`) bilan AYNAN bir xil (shartnoma 2-bo'lim).
 */
import type { I18n, Lang } from "./_shared";
import type { auditLog, ipBlocks, securityIncidents, sessions, users } from "./auth";
import type { media, settings } from "./settings";
import type { navigation, news, pageVersions, pages, programs, uiStrings } from "./content";
import type { leadCounters, leads } from "./leads";

export type { I18n, Lang } from "./_shared";

// ─── Kontent shakllari (sayt bilan bir xil) ───────────────────────────────────

/** Sahifa bloki: saytdagi shakl, props tekis (`{type:"hero", title, subtitle, image, cta}`). */
export type Block = { type: string; id?: string; hidden?: boolean; [k: string]: unknown };

export type PageNav = { title: string; items: { href: string; label: string }[] };
export type PageSeo = { title?: string; description?: string; ogImage?: string | null; noindex?: boolean };

/** Bir tildagi sahifa kontenti (`pages.json` elementi + ixtiyoriy seo). */
export type PageContent = {
  title: string;
  lead: string;
  date: string;
  tag: string;
  desc: string;
  nav: PageNav | null;
  html: string;
  blocks?: Block[];
  seo?: PageSeo;
};

/** Uch tildagi sahifa kontenti (`pages.draft`, `pages.published`, `page_versions.content`). */
export type PageContentI18n = Record<Lang, PageContent>;

export type ProgramSection = { id: string; title: string; html: string };
/** Bir tildagi ta'lim dasturi (`programs/<lang>.json` elementi, `slug`/`code` siz). */
export type ProgramContent = {
  name: string;
  meta: string;
  title: string;
  facts: string[][];
  sections: ProgramSection[];
};
export type ProgramContentI18n = Record<Lang, ProgramContent>;

// ─── Enumlar ──────────────────────────────────────────────────────────────────

export const PAGE_STATUSES = ["draft", "published", "archived"] as const;
export type PageStatus = (typeof PAGE_STATUSES)[number];

export const NAV_MENUS = ["main"] as const;
export type NavMenu = (typeof NAV_MENUS)[number];

export const NEWS_CHANNELS = ["nsu", "yi", "admin"] as const;
export type NewsChannel = (typeof NEWS_CHANNELS)[number];
/** O'zbekcha ruknlar (saytdagi `tag`). Ustun erkin matn — bu ro'yxat UI tanlovi uchun. */
export const NEWS_TAGS = ["Universitet", "Talabalar hayoti", "E’lon", "Ilm-fan", "Xalqaro", "Sport", "Tabrik"] as const;

export const PROGRAM_LEVELS = ["bachelor", "master"] as const;
export type ProgramLevel = (typeof PROGRAM_LEVELS)[number];

export const LEAD_KINDS = ["admission", "contact"] as const;
export type LeadKind = (typeof LEAD_KINDS)[number];
export const LEAD_STATUSES = ["new", "in_progress", "done", "rejected"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Bosh sahifadagi yashirilishi mumkin bo'lgan bo'limlar. */
export const HOME_SECTIONS = [
  "universitet",
  "vista",
  "fakultetlar",
  "yangiliklar",
  "kampus",
  "foydali",
  "galereya",
  "ariza",
  "final",
] as const;
export type HomeSectionId = (typeof HOME_SECTIONS)[number];

// ─── Sozlamalar (`settings.key` → `value`) ───────────────────────────────────

export type SiteContact = {
  phone: string;
  tel: string;
  email: string;
  admission: string;
  apply: string;
  socials: { label: string; href: string }[];
  newsChannels: { label: string; handle: string; url: string }[];
};
export type SiteSeo = { siteUrl: string; defaultOgImage: string | null };
export type HomeSections = {
  hidden: string[];
  university: { value: number; unit: string; label: I18n }[];
  campus: { value: number; unit: I18n; label: I18n }[];
  useful: { href: string; img: string }[];
  gallery: { img: string; title: I18n; note: I18n }[];
  facultyImages: Record<string, string>;
  vistaImage: string;
  finalImage: string;
  newsCount: number;
};
/** `botToken` bazada secret-box bilan shifrlangan holda saqlanadi (B2); bo'sh — o'chirilgan. */
export type TelegramNotify = { enabled: boolean; botToken: string; chatId: string };

export type SettingValues = {
  "site.contact": SiteContact;
  "site.seo": SiteSeo;
  "header.photos": string[];
  "home.sections": HomeSections;
  "telegram.notify": TelegramNotify;
};
export type SettingKey = keyof SettingValues;
export const SETTING_KEYS = ["site.contact", "site.seo", "header.photos", "home.sections", "telegram.notify"] as const satisfies readonly SettingKey[];

// ─── Jadval qatorlari (Row = select, New = insert) ────────────────────────────

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type AuditEntry = typeof auditLog.$inferSelect;
export type SecurityIncident = typeof securityIncidents.$inferSelect;
export type IpBlock = typeof ipBlocks.$inferSelect;

export type Setting = typeof settings.$inferSelect;
export type NewSetting = typeof settings.$inferInsert;
export type Media = typeof media.$inferSelect;
export type NewMedia = typeof media.$inferInsert;

export type Page = typeof pages.$inferSelect;
export type NewPage = typeof pages.$inferInsert;
export type PageVersion = typeof pageVersions.$inferSelect;
export type NewPageVersion = typeof pageVersions.$inferInsert;
export type NavItem = typeof navigation.$inferSelect;
export type NewNavItem = typeof navigation.$inferInsert;
export type UiString = typeof uiStrings.$inferSelect;
export type NewUiString = typeof uiStrings.$inferInsert;
export type News = typeof news.$inferSelect;
export type NewNews = typeof news.$inferInsert;
export type Program = typeof programs.$inferSelect;
export type NewProgram = typeof programs.$inferInsert;
export type Lead = typeof leads.$inferSelect;
export type NewLead = typeof leads.$inferInsert;
export type LeadCounter = typeof leadCounters.$inferSelect;
