/**
 * Interfeys matnlari (ui_strings: key PK, value I18n, group, version). Ruxsat: ui.read / ui.update.
 * Kalitlar seed'dan keladi (sayt `i18n/units/10-ui.json`); admin faqat qiymatni tahrirlaydi.
 */
import { and, asc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { uiStrings, type I18n, type Lang, type UiString } from "../../db/schema";
import { ConflictError, NotFoundError } from "../http/errors";
import { escapeLike } from "../http/query";
import { parseInput } from "../http/validation";
import { defaultDeps } from "./deps";
import type { Actor, Db } from "./types";

const deps = defaultDeps;

const zListQuery = z.object({
  group: z.string().trim().max(60).optional(),
  q: z.string().trim().max(200).optional(),
  /** only rows with an empty translation: "ru" | "en" | "any" */
  missing: z.enum(["ru", "en", "any"]).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  size: z.coerce.number().int().min(1).max(500).default(100),
});
export type UiStringsQuery = z.input<typeof zListQuery>;

const zUpdate = z.object({
  key: z.string().trim().min(1).max(200),
  value: z.object({
    uz: z.string().max(5000),
    ru: z.string().max(5000).default(""),
    en: z.string().max(5000).default(""),
  }),
  version: z.coerce.number().int().min(0),
});

export const uiStringsService = {
  /**
   * List: `{ group?, q?, missing?: "ru"|"en"|"any", page?, size? (≤500) }` → `{ data: UiString[], meta, groups: {group,count}[] }`.
   * `q` matches key and all three languages. Sorted by key. Permission: ui.read.
   */
  async list(actor: Actor, raw: UiStringsQuery = {}) {
    deps.authorize(actor, "ui.read");
    const q = parseInput(zListQuery, raw);
    const db = deps.db();
    const conds: SQL[] = [];
    if (q.group) conds.push(eq(uiStrings.group, q.group));
    if (q.q) {
      const p = `%${escapeLike(q.q)}%`;
      conds.push(or(ilike(uiStrings.key, p), sql`concat_ws(' ', ${uiStrings.value}->>'uz', ${uiStrings.value}->>'ru', ${uiStrings.value}->>'en') ilike ${p}`)!);
    }
    if (q.missing === "ru" || q.missing === "en") conds.push(sql`coalesce(trim(${uiStrings.value}->>${q.missing}), '') = ''`);
    if (q.missing === "any") conds.push(sql`(coalesce(trim(${uiStrings.value}->>'ru'), '') = '' or coalesce(trim(${uiStrings.value}->>'en'), '') = '')`);
    const where = conds.length ? and(...conds) : undefined;
    const [data, cnt, groups] = await Promise.all([
      db.select().from(uiStrings).where(where).orderBy(asc(uiStrings.key)).limit(q.size).offset((q.page - 1) * q.size),
      db.select({ n: sql<number>`count(*)::int` }).from(uiStrings).where(where),
      db.select({ group: uiStrings.group, count: sql<number>`count(*)::int` }).from(uiStrings).groupBy(uiStrings.group).orderBy(asc(uiStrings.group)),
    ]);
    return { data, meta: { page: q.page, size: q.size, total: Number(cnt[0]?.n ?? 0) }, groups: groups.map((g) => ({ group: g.group, count: Number(g.count) })) };
  },

  /** One string by key. Permission: ui.read. */
  async get(actor: Actor, key: string): Promise<UiString> {
    deps.authorize(actor, "ui.read");
    const [r] = await deps.db().select().from(uiStrings).where(eq(uiStrings.key, key)).limit(1);
    if (!r) throw new NotFoundError();
    return r;
  },

  /** Several keys at once (e.g. `home.*` for the Home screen): `prefix` = "home." → rows sorted by key. Permission: ui.read. */
  async byPrefix(actor: Actor, prefix: string): Promise<UiString[]> {
    deps.authorize(actor, "ui.read");
    return deps.db().select().from(uiStrings).where(ilike(uiStrings.key, `${escapeLike(prefix.slice(0, 100))}%`)).orderBy(asc(uiStrings.key));
  },

  /**
   * Update the value: `{ key, value: {uz, ru?, en?}, version }` (optimistic lock → 409 with currentVersion).
   * Plain text (the site renders it escaped). Permission: ui.update.
   */
  async update(actor: Actor, raw: unknown): Promise<UiString> {
    deps.authorize(actor, "ui.update");
    const input = parseInput(zUpdate, raw);
    const value: I18n = { uz: input.value.uz, ru: input.value.ru, en: input.value.en };
    const row = await deps.db().transaction(async (txx) => {
      const tx = txx as Db;
      const [ex] = await tx.select().from(uiStrings).where(eq(uiStrings.key, input.key)).limit(1);
      if (!ex) throw new NotFoundError("Matn kaliti topilmadi");
      if (ex.version !== input.version) throw new ConflictError(undefined, { currentVersion: ex.version });
      const [r] = await tx
        .update(uiStrings)
        .set({ value, updatedAt: new Date(), version: sql`${uiStrings.version} + 1` })
        .where(and(eq(uiStrings.key, input.key), eq(uiStrings.version, input.version)))
        .returning();
      if (!r) throw new ConflictError(undefined, { currentVersion: ex.version });
      await deps.audit({ actor: actor.userId, action: "ui_strings.update", entity: "ui_strings", entityId: input.key, before: { value: ex.value }, after: { value }, ip: actor.ip ?? null }, tx);
      return r;
    });
    deps.revalidate?.("ui_strings");
    return row;
  },

  /** Bulk update in one transaction: `{ items: [{key, value, version}] }` (≤ 300; all-or-nothing). Permission: ui.update. */
  async bulkUpdate(actor: Actor, raw: unknown): Promise<UiString[]> {
    deps.authorize(actor, "ui.update");
    const { items } = parseInput(z.object({ items: z.array(zUpdate).min(1).max(300) }), raw);
    const out = await deps.db().transaction(async (txx) => {
      const tx = txx as Db;
      const res: UiString[] = [];
      for (const [i, it] of items.entries()) {
        const value: I18n = { uz: it.value.uz, ru: it.value.ru, en: it.value.en };
        const [r] = await tx
          .update(uiStrings)
          .set({ value, updatedAt: new Date(), version: sql`${uiStrings.version} + 1` })
          .where(and(eq(uiStrings.key, it.key), eq(uiStrings.version, it.version)))
          .returning();
        if (!r) {
          const [ex] = await tx.select({ version: uiStrings.version }).from(uiStrings).where(eq(uiStrings.key, it.key)).limit(1);
          if (!ex) throw new NotFoundError(`Kalit topilmadi: ${it.key}`);
          throw new ConflictError(`${it.key} boshqa foydalanuvchi tomonidan o'zgartirilgan`, { currentVersion: ex.version, index: i, key: it.key });
        }
        res.push(r);
      }
      await deps.audit({ actor: actor.userId, action: "ui_strings.bulk_update", entity: "ui_strings", entityId: null, after: { keys: items.map((x) => x.key) }, ip: actor.ip ?? null }, tx);
      return res;
    });
    deps.revalidate?.("ui_strings");
    return out;
  },
};

/** Public dictionary for one language: key → text (empty translation → uz). */
export async function publicDict(lang: Lang, db: Db = deps.db()): Promise<Record<string, string>> {
  const rows = await db.select({ key: uiStrings.key, value: uiStrings.value }).from(uiStrings).orderBy(asc(uiStrings.key));
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value?.[lang]?.trim() ? r.value[lang] : (r.value?.uz ?? "");
  return out;
}
