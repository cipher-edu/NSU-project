/**
 * Savat: barcha yumshoq o'chirilgan yozuvlar (pages, news, programs, leads, navigation, media).
 * "Kim o'chirdi" — audit_log dagi oxirgi `<entity>.delete` yozuvidan. Tiklash — har bir xizmatning `.restore()` orqali
 * (ruxsat, audit, revalidate). O'chirilgan ota menyu bandi bo'lsa `withParents` bilan avval ota tiklanadi.
 * Bu yerda hech narsa qattiq o'chirilmaydi.
 */
import { and, eq, inArray, isNotNull, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { z } from "zod";
import * as s from "../../db/schema";
import { ConflictError, NotFoundError, ValidationError } from "../http/errors";
import { escapeLike } from "../http/query";
import { parseInput, UUID_RE } from "../http/validation";
import { can, defaultDeps } from "./deps";
import { leadsService } from "./leads";
import { navigationService } from "./navigation";
import { newsService } from "./news";
import { pagesService } from "./pages";
import { programsService } from "./programs";
import { mediaService } from "./resources";
import type { Actor, Db } from "./types";

const deps = defaultDeps;

type Restorer = { restore(actor: Actor, id: string): Promise<unknown> };
type Def = {
  type: string;
  label: string;
  table: PgTable;
  id: PgColumn;
  deletedAt: PgColumn;
  name: SQL;
  parent?: { type: string; col: PgColumn };
  readPerm: string;
  deletePerm: string;
  svc: Restorer;
  depth: number;
};

const uz = (c: PgColumn) => sql`coalesce(${c}->>'uz', '')`;

const DEFS: Def[] = [
  { type: "pages", label: "Sahifa", table: s.pages, id: s.pages.id, deletedAt: s.pages.deletedAt, name: sql`concat_ws(' · ', ${s.pages.draft}->'uz'->>'title', ${s.pages.path})`, readPerm: "pages.read", deletePerm: "pages.delete", svc: pagesService, depth: 1 },
  { type: "news", label: "Yangilik", table: s.news, id: s.news.id, deletedAt: s.news.deletedAt, name: uz(s.news.title), readPerm: "news.read", deletePerm: "news.delete", svc: newsService, depth: 1 },
  { type: "programs", label: "Ta'lim dasturi", table: s.programs, id: s.programs.id, deletedAt: s.programs.deletedAt, name: sql`concat_ws(' · ', ${s.programs.code}, ${s.programs.data}->'uz'->>'name')`, readPerm: "programs.read", deletePerm: "programs.delete", svc: programsService, depth: 1 },
  { type: "leads", label: "Ariza", table: s.leads, id: s.leads.id, deletedAt: s.leads.deletedAt, name: sql`concat_ws(' · ', ${s.leads.number}, ${s.leads.name}, ${s.leads.phone})`, readPerm: "leads.read", deletePerm: "leads.delete", svc: leadsService, depth: 1 },
  { type: "navigation", label: "Menyu bandi", table: s.navigation, id: s.navigation.id, deletedAt: s.navigation.deletedAt, name: uz(s.navigation.label), parent: { type: "navigation", col: s.navigation.parentId }, readPerm: "navigation.read", deletePerm: "navigation.update", svc: navigationService, depth: 1 },
  { type: "media", label: "Media", table: s.media, id: s.media.id, deletedAt: s.media.deletedAt, name: sql`${s.media.path}`, readPerm: "media.read", deletePerm: "media.delete", svc: mediaService, depth: 1 },
];
const BY_TYPE = new Map(DEFS.map((d) => [d.type, d]));

/** Types + Uzbek labels (UI filter). */
export const TRASH_TYPES: { value: string; label: string }[] = DEFS.map((d) => ({ value: d.type, label: d.label }));

export const zTrashQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  size: z.coerce.number().int().min(1).max(100).default(20),
  type: z.string().max(400).optional(),
  from: z.iso.datetime({ offset: true }).or(z.iso.date()).optional(),
  to: z.iso.datetime({ offset: true }).or(z.iso.date()).optional(),
  q: z.string().trim().max(200).optional(),
});
export type TrashQuery = z.input<typeof zTrashQuery>;

export type TrashItem = {
  type: string;
  typeLabel: string;
  id: string;
  name: string;
  deletedAt: string;
  deletedBy: { id: string | null; login: string | null; name: string | null } | null;
  parent: { type: string; typeLabel: string; id: string; name: string; deleted: boolean } | null;
  canRestore: boolean;
};

type RawRow = { type: string; id: string; name: string | null; parent_id: string | null; deleted_at: string | Date; actor_id: string | null; actor_label: string | null; actor_login: string | null; actor_name: string | null };

function rowsOf<T>(res: unknown): T[] {
  return ((res as { rows?: T[] }).rows ?? (res as T[])) as T[];
}
const toIso = (d: string | Date) => (d instanceof Date ? d.toISOString() : new Date(d).toISOString());

async function fetchRefs(db: Db, def: Def, ids: string[]) {
  if (!ids.length) return [];
  const p = def.parent;
  return db
    .select({ id: def.id, name: sql<string>`${def.name}`, deletedAt: def.deletedAt, parentId: p ? sql<string | null>`${p.col}::text` : sql<null>`null` })
    .from(def.table)
    .where(inArray(def.id, ids)) as unknown as Promise<{ id: string; name: string; deletedAt: Date | null; parentId: string | null }[]>;
}

async function deletedAncestors(db: Db, def: Def, id: string): Promise<{ type: string; id: string; name: string; def: Def }[]> {
  const out: { type: string; id: string; name: string; def: Def }[] = [];
  let cur: { def: Def; id: string } | null = { def, id };
  for (let guard = 0; cur && guard < 10; guard++) {
    const [row] = await fetchRefs(db, cur.def, [cur.id]);
    if (!row || !cur.def.parent || !row.parentId) break;
    const pdef: Def = BY_TYPE.get(cur.def.parent.type)!;
    const [prow] = await fetchRefs(db, pdef, [row.parentId]);
    if (!prow) break;
    if (prow.deletedAt) out.push({ type: pdef.type, id: prow.id, name: prow.name, def: pdef });
    cur = { def: pdef, id: prow.id };
  }
  return out;
}

const zRestore = z.object({ type: z.string().max(40), id: z.string().regex(UUID_RE, "Identifikator noto'g'ri"), withParents: z.boolean().optional() });
const zBulkRestore = z.object({ items: z.array(z.object({ type: z.string().max(40), id: z.string().regex(UUID_RE) })).min(1).max(200), withParents: z.boolean().optional() });

export const trashService = {
  types: TRASH_TYPES,

  /** Soft-deleted rows the actor may read, newest first: `{ page?, size?, type? (comma list), from?, to?, q? }`. */
  async list(actor: Actor, raw: TrashQuery = {}) {
    const q = parseInput(zTrashQuery, raw);
    const wanted = q.type ? new Set(q.type.split(",").map((t) => t.trim()).filter(Boolean)) : null;
    if (wanted) for (const t of wanted) if (!BY_TYPE.has(t)) throw new ValidationError("So'rov parametri noto'g'ri", { type: `Noma'lum tur: ${t}` });
    const from = q.from ? new Date(q.from) : null;
    const to = q.to ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(q.to) ? `${q.to}T23:59:59.999Z` : q.to) : null;
    const parts: SQL[] = [];
    for (const def of DEFS) {
      if (wanted && !wanted.has(def.type)) continue;
      if (!can(actor, def.readPerm)) continue;
      const conds: SQL[] = [isNotNull(def.deletedAt)];
      if (from) conds.push(sql`${def.deletedAt} >= ${from.toISOString()}`);
      if (to) conds.push(sql`${def.deletedAt} <= ${to.toISOString()}`);
      if (q.q) conds.push(sql`(${def.name})::text ilike ${`%${escapeLike(q.q)}%`}`);
      parts.push(
        sql`select ${def.type}::text as type, ${def.id}::text as id, (${def.name})::text as name, ${def.parent ? sql`${def.parent.col}::text` : sql`null::text`} as parent_id, ${def.deletedAt} as deleted_at from ${def.table} where ${and(...conds)}`,
      );
    }
    if (!parts.length) return { data: [] as TrashItem[], meta: { page: q.page, size: q.size, total: 0 } };
    const db = deps.db();
    const union = sql.join(parts, sql` union all `);
    const [countRes, res] = await Promise.all([
      db.execute(sql`select count(*)::int as n from (${union}) u`),
      db.execute(sql`
        select u.*, a.actor_id::text as actor_id, a.actor_label, us.login as actor_login, us.name as actor_name
        from (${union}) u
        left join lateral (
          select al.actor_id, al.actor_label from ${s.auditLog} al
          where al.entity = u.type and al.entity_id = u.id and al.action = u.type || '.delete'
          order by al.at desc limit 1
        ) a on true
        left join ${s.users} us on us.id = a.actor_id
        order by u.deleted_at desc, u.type, u.id
        limit ${q.size} offset ${(q.page - 1) * q.size}`),
    ]);
    const total = Number(rowsOf<{ n: number }>(countRes)[0]?.n ?? 0);
    const rows = rowsOf<RawRow>(res);
    const parentIds = new Map<string, Set<string>>();
    for (const row of rows) {
      const p = BY_TYPE.get(row.type)!.parent;
      if (p && row.parent_id) (parentIds.get(p.type) ?? parentIds.set(p.type, new Set()).get(p.type)!).add(row.parent_id);
    }
    const parents = new Map<string, { name: string; deleted: boolean }>();
    for (const [type, ids] of parentIds) for (const pr of await fetchRefs(db, BY_TYPE.get(type)!, [...ids])) parents.set(`${type}:${pr.id}`, { name: pr.name, deleted: !!pr.deletedAt });
    const data: TrashItem[] = rows.map((row) => {
      const def = BY_TYPE.get(row.type)!;
      const p = def.parent;
      const pr = p && row.parent_id ? parents.get(`${p.type}:${row.parent_id}`) : undefined;
      return {
        type: row.type,
        typeLabel: def.label,
        id: row.id,
        name: row.name || "—",
        deletedAt: toIso(row.deleted_at),
        deletedBy: row.actor_id || row.actor_label ? { id: row.actor_id, login: row.actor_login ?? row.actor_label, name: row.actor_name } : null,
        parent: p && row.parent_id && pr ? { type: p.type, typeLabel: BY_TYPE.get(p.type)!.label, id: row.parent_id, name: pr.name, deleted: pr.deleted } : null,
        canRestore: can(actor, def.deletePerm),
      };
    });
    return { data, meta: { page: q.page, size: q.size, total } };
  },

  /**
   * Restore one row: `{ type, id, withParents? }`. Deleted ancestor without `withParents` → 409 CONFLICT with `details.parents`.
   */
  async restore(actor: Actor, raw: unknown) {
    const input = parseInput(zRestore, raw);
    const def = BY_TYPE.get(input.type);
    if (!def) throw new ValidationError("Tur noto'g'ri", { type: "Noma'lum tur" });
    deps.authorize(actor, def.deletePerm);
    const db = deps.db();
    const [row] = (await db.select({ id: def.id, deletedAt: def.deletedAt }).from(def.table).where(eq(def.id, input.id)).limit(1)) as { id: string; deletedAt: Date | null }[];
    if (!row) throw new NotFoundError();
    if (!row.deletedAt) throw new ValidationError("Yozuv o'chirilmagan", { id: "Allaqachon faol" });
    const ancestors = await deletedAncestors(db, def, input.id);
    if (ancestors.length && !input.withParents) {
      throw new ConflictError("Yuqori yozuv ham o'chirilgan — avval uni tiklang yoki ikkalasini birga tiklang", {
        reason: "PARENT_DELETED",
        parents: ancestors.map((a) => ({ type: a.type, typeLabel: a.def.label, id: a.id, name: a.name })),
      });
    }
    const restoredParents: { type: string; id: string }[] = [];
    for (const a of [...ancestors].reverse()) {
      await a.def.svc.restore(actor, a.id);
      restoredParents.push({ type: a.type, id: a.id });
    }
    await def.svc.restore(actor, input.id);
    return { type: def.type, id: input.id, restoredParents };
  },

  /** Restores several rows (each its own transaction; failures reported per row): `{ items: [{type,id}], withParents? }`. */
  async bulkRestore(actor: Actor, raw: unknown) {
    const input = parseInput(zBulkRestore, raw);
    const items = [...new Map(input.items.map((i) => [`${i.type}:${i.id}`, i])).values()].sort((a, b) => (BY_TYPE.get(a.type)?.depth ?? 9) - (BY_TYPE.get(b.type)?.depth ?? 9));
    const results: { type: string; id: string; ok: boolean; code?: string; message?: string; restoredParents?: { type: string; id: string }[] }[] = [];
    for (const it of items) {
      try {
        const r = await trashService.restore(actor, { ...it, withParents: input.withParents });
        results.push({ type: it.type, id: it.id, ok: true, restoredParents: r.restoredParents });
      } catch (e) {
        if (e instanceof ValidationError && e.fields?.id === "Allaqachon faol" && results.some((x) => x.restoredParents?.some((p) => p.type === it.type && p.id === it.id))) {
          results.push({ type: it.type, id: it.id, ok: true });
          continue;
        }
        const err = e as { code?: string; message?: string };
        results.push({ type: it.type, id: it.id, ok: false, code: err.code ?? "INTERNAL", message: err.code ? err.message : "Kutilmagan xato" });
      }
    }
    return { restored: results.filter((x) => x.ok).length, failed: results.filter((x) => !x.ok).length, results };
  },
};
