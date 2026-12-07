import { integer, jsonb, timestamp, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { sql, type SQL } from "drizzle-orm";

/** Uch tilli matn. `uz` majburiy; tarjima yo'q bo'lsa `ru`/`en` bo'sh qator. */
export type I18n = { uz: string; ru: string; en: string };
export const LANGS = ["uz", "ru", "en"] as const;
export type Lang = (typeof LANGS)[number];

/** Bo'sh tarjima (faqat uz to'ldirilgan). */
export const i18nText = (uz: string, ru = "", en = ""): I18n => ({ uz, ru, en });

/** uuid PK (gen_random_uuid()). */
export const pk = () => uuid("id").primaryKey().defaultRandom();

/** jsonb {uz,ru,en} ustuni. */
export const i18n = (name: string) => jsonb(name).$type<I18n>();

/** createdAt / updatedAt (timestamptz). updatedAt ni xizmat qatlami yangilaydi ($onUpdate ham qo'yilgan). */
export const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** Yumshoq o'chirish. */
export const softDelete = {
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
};

/** Optimistik qulf: har yangilashda +1; mos kelmasa 409 CONFLICT. */
export const versioned = {
  version: integer("version").notNull().default(1),
};

/** Tahrirlanadigan obyektlar uchun standart ustunlar to'plami. */
export const editable = { ...timestamps, ...softDelete, ...versioned };

/** Matn ustuni uchun `IN (...)` check ifodasi (enum o'rniga — keyin kengaytirish oson). */
export function inList(column: AnyPgColumn, values: readonly string[]): SQL {
  return sql`${column} in (${sql.join(
    values.map((v) => sql.raw(`'${v.replace(/'/g, "''")}'`)),
    sql`, `,
  )})`;
}
