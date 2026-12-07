/**
 * Ta'lim dasturlari (programs: level bachelor/master, slug, code, data Record<Lang, ProgramContent>).
 * Ruxsat: programs.read/create/update/delete. Sections html sanitize qilinadi.
 */
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { programs, PROGRAM_LEVELS, type Lang, type Program, type ProgramContent } from "../../db/schema";
import { ValidationError } from "../http/errors";
import { escapeLike, type ListQuery } from "../http/query";
import { zProgramContentI18n } from "./content-schemas";
import { createCrudService } from "./crud";
import { defaultDeps } from "./deps";
import { zSort, zText } from "./schemas";
import type { Actor, Db } from "./types";

const deps = defaultDeps;

const zProgramSlug = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9-]+$/, "Faqat kichik lotin harflari, raqam va '-'");

const programBase = z.object({
  level: z.enum(PROGRAM_LEVELS),
  slug: zProgramSlug,
  code: zText(40).optional(),
  data: zProgramContentI18n,
  sortOrder: zSort.optional(),
  isActive: z.boolean().optional(),
});

async function assertSlugFree(tx: Db, level: string, slug: string, exceptId?: string) {
  const conds = [eq(programs.level, level as Program["level"]), eq(programs.slug, slug), isNull(programs.deletedAt)];
  if (exceptId) conds.push(ne(programs.id, exceptId));
  const [dup] = await tx.select({ id: programs.id }).from(programs).where(and(...conds)).limit(1);
  if (dup) throw new ValidationError("Bu slug band", { slug: "Shu bosqichda bunday dastur mavjud" });
}

function programSearch(q: string | undefined) {
  if (!q) return undefined;
  const p = `%${escapeLike(q)}%`;
  return sql`(${programs.slug} ilike ${p} or ${programs.code} ilike ${p} or concat_ws(' ', ${programs.data}->'uz'->>'name', ${programs.data}->'ru'->>'name', ${programs.data}->'en'->>'name') ilike ${p})`;
}

/**
 * CRUD: `list(actor, ListQuery)` (sort: sortOrder, code, slug, updatedAt; filter: level, isActive; q: slug/code/name),
 * `get`, `create(actor, {level, slug, code?, data: {uz, ru?, en?}, sortOrder?, isActive?})`, `update(actor, id, {version, ...})`,
 * `remove`, `restore`, `reorder(actor, ids)`, `bulkUpdate`, `bulkRemove`.
 */
const base = createCrudService({
  table: programs,
  entity: "programs",
  resource: "programs",
  createSchema: programBase,
  updateSchema: programBase.partial(),
  sortable: { sortOrder: programs.sortOrder, code: programs.code, slug: programs.slug, updatedAt: programs.updatedAt, createdAt: programs.createdAt },
  defaultSort: "sortOrder",
  filterable: { level: programs.level, isActive: programs.isActive },
  searchable: [programs.slug, programs.code],
  prepareCreate: async (input, { tx }) => {
    await assertSlugFree(tx, input.level, input.slug);
    return { ...input, code: input.code ?? "" };
  },
  prepareUpdate: async (input, ex, { tx }) => {
    const level = input.level ?? ex.level;
    const slug = input.slug ?? ex.slug;
    if (level !== ex.level || slug !== ex.slug) await assertSlugFree(tx, level, slug, ex.id);
    return input;
  },
  deps,
});

export const programsService = {
  ...base,
  list: (actor: Actor, q: ListQuery) => base.list(actor, { ...q, q: undefined }, programSearch(q.q)),
};

/* ───────── public ───────── */

/** Site `Program` (navdu-web src/lib/programs.ts). */
export type PublicProgram = { slug: string; code: string } & ProgramContent;

function resolve(data: Program["data"], lang: Lang): ProgramContent {
  const uz = data.uz;
  const cur = data[lang];
  if (!cur || !cur.name?.trim()) return uz;
  return {
    name: cur.name,
    meta: cur.meta?.trim() ? cur.meta : uz.meta,
    title: cur.title?.trim() ? cur.title : uz.title,
    facts: cur.facts?.length ? cur.facts : uz.facts,
    sections: cur.sections?.length ? cur.sections : uz.sections,
  };
}

/** Active programs by level, content resolved to `lang` (fallback uz). Order: uz → sortOrder, ru/en → name in that language. */
export async function publicPrograms(lang: Lang, db: Db = deps.db()): Promise<{ bachelor: PublicProgram[]; master: PublicProgram[] }> {
  const rows = await db
    .select()
    .from(programs)
    .where(and(eq(programs.isActive, true), isNull(programs.deletedAt)))
    .orderBy(programs.sortOrder);
  const coll = new Intl.Collator(lang, { sensitivity: "base", numeric: true });
  const out: { bachelor: PublicProgram[]; master: PublicProgram[] } = { bachelor: [], master: [] };
  for (const r of rows) out[r.level].push({ slug: r.slug, code: r.code, ...resolve(r.data, lang) });
  // uz: admin order (sortOrder; seed = the site's current uz order). ru/en: by name in that language (site's current order).
  if (lang !== "uz") {
    out.bachelor.sort((a, b) => coll.compare(a.name, b.name));
    out.master.sort((a, b) => coll.compare(a.name, b.name));
  }
  return out;
}
