import type { Tone } from "./_temp-ui";

/** Arizalar holatlari (shartnoma: leads.status). */
export const LEAD_STATUSES = ["new", "in_progress", "done", "rejected"] as const;
export type LeadStatusId = (typeof LEAD_STATUSES)[number];

export const LEAD_STATUS_META: Record<string, { label: string; tone: Tone }> = {
  new: { label: "Yangi", tone: "blue" },
  in_progress: { label: "Ishlanmoqda", tone: "amber" },
  done: { label: "Yakunlandi", tone: "green" },
  rejected: { label: "Rad etildi", tone: "gray" },
};

export const LEAD_KIND_LABEL: Record<string, string> = { admission: "Qabul arizasi", contact: "Aloqa / savol" };

/** Sahifa holatlari (D2 BlockEditor ham ishlatadi). */
export const PAGE_STATUS_META: Record<string, { label: string; tone: Tone }> = {
  draft: { label: "Qoralama", tone: "gray" },
  published: { label: "E'lon qilingan", tone: "green" },
  changed: { label: "O'zgarish bor", tone: "amber" },
  archived: { label: "Arxiv", tone: "gray" },
};

/** Yangiliklar ruknlari (shartnoma: news.tag). */
export const NEWS_TAGS = ["Universitet", "E’lon", "Ilm-fan", "Xalqaro", "Talabalar hayoti", "Sport", "Tabrik"] as const;

export const PROGRAM_LEVEL_LABEL: Record<string, string> = { bachelor: "Bakalavriat", master: "Magistratura" };
