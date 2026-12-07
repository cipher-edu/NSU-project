/** D2 ekranlari uchun umumiy turlar (Server Actions natijasi, ro'yxat so'rovi). */

export type I18n = { uz: string; ru: string; en: string };

export type ActionError = {
  ok: false;
  code: "VALIDATION" | "NOT_FOUND" | "FORBIDDEN" | "UNAUTHORIZED" | "CONFLICT" | "RATE_LIMIT" | "INTERNAL";
  message: string;
  fields?: Record<string, string>;
};
export type ActionResult<T = unknown> = { ok: true; data: T } | ActionError;

export type SortDir = "asc" | "desc";
export type ListQuery = {
  page: number;
  size: number;
  q: string;
  sort: string | null; // "createdAt" yoki "-createdAt"
  filter: Record<string, string>;
};
export type ListMeta = { page: number; size: number; total: number };

/** URL searchParams → ListQuery. Filtrlar `f.<kalit>=<qiymat>` ko'rinishida. */
export function parseListQuery(sp: Record<string, string | string[] | undefined>, defaults?: Partial<ListQuery>): ListQuery {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const page = Math.max(1, Number(one(sp.page)) || defaults?.page || 1);
  const size = Math.min(100, Math.max(5, Number(one(sp.size)) || defaults?.size || 25));
  const filter: Record<string, string> = { ...(defaults?.filter ?? {}) };
  for (const [k, v] of Object.entries(sp)) {
    const val = one(v);
    if (k.startsWith("f.") && val) filter[k.slice(2)] = val;
  }
  return { page, size, q: one(sp.q) ?? "", sort: one(sp.sort) ?? defaults?.sort ?? null, filter };
}

export const emptyI18n = (): I18n => ({ uz: "", ru: "", en: "" });

export function formatMoney(n: number | null | undefined): string {
  if (n == null) return "—";
  return `${String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} so'm`;
}

const TASHKENT_DT = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Asia/Tashkent",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatDateTime(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const x = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(x.getTime())) return "—";
  return TASHKENT_DT.format(x).replace(",", "");
}

export function formatRelative(d: string | Date, now = Date.now()): string {
  const t = typeof d === "string" ? new Date(d).getTime() : d.getTime();
  const s = Math.round((now - t) / 1000);
  if (s < 60) return "hozirgina";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} daq oldin`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} soat oldin`;
  return formatDateTime(new Date(t));
}

/** i18n qiymatning o'zbekcha matni (bo'sh bo'lsa ru/en). */
export function tr(v: unknown): string {
  if (!v || typeof v !== "object") return typeof v === "string" ? v : "";
  const o = v as Partial<I18n>;
  return o.uz || o.ru || o.en || "";
}
