import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
  type InferInsertModel,
  type InferSelectModel,
  type SQL,
} from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { z } from "zod";
import { NotFoundError, ValidationError, ConflictError } from "../http/errors";
import { escapeLike, type ListQuery } from "../http/query";
import { parseInput, UUID_RE } from "../http/validation";
import type { Actor, Db, ServiceDeps } from "./types";

export type ListResult<T> = { data: T[]; meta: { page: number; size: number; total: number } };

type Op = "create" | "update" | "delete" | "restore";

export type CrudConfig<T extends PgTable, CS extends z.ZodType, US extends z.ZodType, DTO> = {
  table: T;
  /** audit entity name, e.g. "news" */
  entity: string;
  /** permission prefix (rbac resource), e.g. "news" → news.read / news.create / news.update / news.delete */
  resource: string;
  /** Override the permission for an action (e.g. navigation has only read/update). */
  permissionFor?: (action: "read" | "create" | "update" | "delete") => string;
  createSchema: CS;
  /** update schema WITHOUT version (version is handled by the factory) */
  updateSchema: US;
  /** API sort field → column. Keys are also the whitelist for `sort`. */
  sortable: Record<string, PgColumn>;
  defaultSort?: string;
  /** API filter field → column. */
  filterable?: Record<string, PgColumn>;
  /** Columns searched by `q` (jsonb i18n columns are searched in uz/ru/en). */
  searchable?: PgColumn[];
  /** Phone columns — `q` digits are matched against the column's digits (formatting ignored). */
  phoneSearch?: PgColumn[];
  /** Filters that are not a plain column (e.g. jsonb paths): `filter[name]=raw` → SQL. */
  customFilters?: Record<string, (raw: string) => SQL>;
  /** Row → API shape (strip internal fields). Default: identity. */
  toDTO?: (row: InferSelectModel<T>, actor?: Actor) => DTO;
  /** Map validated create input → insert values. */
  prepareCreate?: (input: z.output<CS>, ctx: HookCtx) => Promise<Partial<InferInsertModel<T>>> | Partial<InferInsertModel<T>>;
  /** Map validated update input → patch. */
  prepareUpdate?: (
    input: z.output<US>,
    existing: InferSelectModel<T>,
    ctx: HookCtx,
  ) => Promise<Partial<InferInsertModel<T>>> | Partial<InferInsertModel<T>>;
  /** Runs inside the same transaction after each write. */
  afterWrite?: (op: Op, row: InferSelectModel<T>, before: InferSelectModel<T> | null, ctx: HookCtx) => Promise<void> | void;
  /** Extra mandatory WHERE — applied to all reads/writes. */
  baseWhere?: (actor: Actor) => SQL | undefined;
  /** Default true: every committed write calls deps.revalidate (site cache). */
  revalidate?: boolean;
  deps: ServiceDeps;
};

export type HookCtx = { actor: Actor; tx: Db };

type Cols = Record<string, PgColumn>;

function isI18nColumn(c: PgColumn) {
  return c.dataType === "json" || c.columnType === "PgJsonb" || c.columnType === "PgJson";
}

function coerceFilterValue(col: PgColumn, raw: string): unknown {
  if (col.dataType === "boolean") {
    if (raw === "true" || raw === "1") return true;
    if (raw === "false" || raw === "0") return false;
    throw new ValidationError("Filtr qiymati noto'g'ri", { [`filter.${col.name}`]: "true yoki false" });
  }
  if (col.dataType === "number") {
    const n = Number(raw);
    if (!Number.isFinite(n)) throw new ValidationError("Filtr qiymati noto'g'ri", { [`filter.${col.name}`]: "Son bo'lishi kerak" });
    return n;
  }
  if (col.columnType === "PgUUID" && !UUID_RE.test(raw)) {
    throw new ValidationError("Filtr qiymati noto'g'ri", { [`filter.${col.name}`]: "Identifikator noto'g'ri" });
  }
  return raw;
}

function diff(before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  if (!before || !after) return { before, after };
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (k === "updatedAt" || k === "version") continue;
    if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) {
      b[k] = before[k];
      a[k] = after[k];
    }
  }
  return { before: b, after: a };
}

/**
 * Generic CRUD over a Drizzle table. Every method:
 *  1) checks permission (deps.authorize) unless actor.system,
 *  2) writes audit_log in the same transaction,
 *  3) after commit calls deps.revalidate (site cache).
 * Versioned tables use an optimistic lock (`version` in the update input → 409 on mismatch).
 * Soft delete when the table has `deletedAt`.
 */
export function createCrudService<T extends PgTable, CS extends z.ZodType, US extends z.ZodType, DTO = InferSelectModel<T>>(
  cfg: CrudConfig<T, CS, US, DTO>,
) {
  type Row = InferSelectModel<T>;
  const cols = getTableColumns(cfg.table) as unknown as Cols;
  const idCol = cols.id;
  if (!idCol) throw new Error(`crud(${cfg.entity}): table has no id column`);
  const deletedCol = cols.deletedAt as PgColumn | undefined;
  const versionCol = cols.version as PgColumn | undefined;
  const updatedCol = cols.updatedAt as PgColumn | undefined;
  const toDTO = (r: Row, actor?: Actor): DTO => (cfg.toDTO ? cfg.toDTO(r, actor) : (r as unknown as DTO));
  const { deps } = cfg;
  const tbl = cfg.table as PgTable;

  function can(actor: Actor, action: "read" | "create" | "update" | "delete") {
    if (actor.system) return;
    deps.authorize(actor, cfg.permissionFor ? cfg.permissionFor(action) : `${cfg.resource}.${action}`);
  }

  function baseConds(actor: Actor): SQL[] {
    const base = cfg.baseWhere?.(actor);
    return base ? [base] : [];
  }

  async function findRow(db: Db, actor: Actor, id: string, withDeleted: boolean): Promise<Row | null> {
    if (!UUID_RE.test(id)) return null;
    const where = [eq(idCol, id), ...baseConds(actor)];
    if (deletedCol && !withDeleted) where.push(isNull(deletedCol));
    const rows = await db.select().from(tbl).where(and(...where)).limit(1);
    return (rows[0] as Row | undefined) ?? null;
  }

  /** After commit: tell the public site that content changed (fire-and-forget). */
  function fire() {
    if (cfg.revalidate !== false) deps.revalidate?.(cfg.entity);
  }

  async function list(actor: Actor, q: ListQuery, extra?: SQL): Promise<ListResult<DTO>> {
    can(actor, "read");
    const db = deps.db();
    const conds = baseConds(actor);
    if (extra) conds.push(extra);
    if (deletedCol) {
      if (q.deleted === "only") conds.push(isNotNull(deletedCol));
      else if (q.deleted !== "with") conds.push(isNull(deletedCol));
    }
    for (const [field, raw] of Object.entries(q.filter)) {
      const custom = cfg.customFilters?.[field];
      if (custom) {
        conds.push(custom(raw));
        continue;
      }
      const col = cfg.filterable?.[field];
      if (!col) throw new ValidationError("So'rov parametri noto'g'ri", { [`filter.${field}`]: "Bu maydon bo'yicha filtr yo'q" });
      if (raw === "null") {
        conds.push(isNull(col));
        continue;
      }
      const values = raw.split(",").map((v) => v.trim()).filter(Boolean).slice(0, 50).map((v) => coerceFilterValue(col, v));
      if (values.length === 0) continue;
      conds.push(values.length === 1 ? eq(col, values[0]) : inArray(col, values));
    }
    if (q.q && cfg.searchable?.length) {
      const pattern = `%${escapeLike(q.q)}%`;
      const parts = cfg.searchable.map((c) =>
        isI18nColumn(c) ? sql`concat_ws(' ', ${c}->>'uz', ${c}->>'ru', ${c}->>'en') ilike ${pattern}` : sql`${c}::text ilike ${pattern}`,
      );
      const digits = q.q.replace(/\D/g, "");
      if (digits.length >= 3) for (const c of cfg.phoneSearch ?? []) parts.push(sql`regexp_replace(${c}, '\\D', '', 'g') like ${`%${digits}%`}`);
      conds.push(or(...parts)!);
    }
    const where = conds.length ? and(...conds) : undefined;
    const orderBy = q.sort.map((s) => {
      const col = cfg.sortable[s.field];
      if (!col) throw new ValidationError("So'rov parametri noto'g'ri", { sort: `Ruxsat etilmagan maydon: ${s.field}` });
      return s.dir === "desc" ? desc(col) : asc(col);
    });
    orderBy.push(asc(idCol)); // stable pagination

    const [rows, countRows] = await Promise.all([
      db
        .select()
        .from(tbl)
        .where(where)
        .orderBy(...orderBy)
        .limit(q.size)
        .offset((q.page - 1) * q.size),
      db.select({ n: sql<number>`count(*)::int` }).from(tbl).where(where),
    ]);
    return { data: (rows as Row[]).map((r) => toDTO(r, actor)), meta: { page: q.page, size: q.size, total: Number(countRows[0]?.n ?? 0) } };
  }

  async function getRow(actor: Actor, id: string, opts: { withDeleted?: boolean } = {}): Promise<Row> {
    can(actor, "read");
    const row = await findRow(deps.db(), actor, id, !!opts.withDeleted);
    if (!row) throw new NotFoundError();
    return row;
  }

  async function get(actor: Actor, id: string, opts: { withDeleted?: boolean } = {}): Promise<DTO> {
    return toDTO(await getRow(actor, id, opts), actor);
  }

  async function create(actor: Actor, rawInput: unknown): Promise<DTO> {
    can(actor, "create");
    const input = parseInput(cfg.createSchema, rawInput);
    const created = await deps.db().transaction(async (tx) => {
      const ctx = { actor, tx: tx as Db };
      const values = { ...(cfg.prepareCreate ? await cfg.prepareCreate(input, ctx) : (input as Record<string, unknown>)) } as Record<string, unknown>;
      for (const k of ["id", "version", "deletedAt", "createdAt", "updatedAt"]) delete values[k];
      const [row] = (await tx.insert(tbl).values(values as never).returning()) as Row[];
      await cfg.afterWrite?.("create", row, null, ctx);
      await deps.audit(
        { actor: actor.userId, action: `${cfg.entity}.create`, entity: cfg.entity, entityId: String((row as Record<string, unknown>).id), after: row, ip: actor.ip ?? null },
        tx as Db,
      );
      return row;
    });
    fire();
    return toDTO(created, actor);
  }

  function parseUpdate(rawInput: unknown): { expected: number | undefined; input: z.output<US> } {
    const obj = (rawInput && typeof rawInput === "object" ? rawInput : {}) as Record<string, unknown>;
    const { version: rawVersion, ...rest } = obj;
    let expected: number | undefined;
    if (versionCol) {
      expected = typeof rawVersion === "string" && /^\d+$/.test(rawVersion) ? Number(rawVersion) : (rawVersion as number);
      if (!Number.isInteger(expected)) throw new ValidationError("Versiya ko'rsatilmagan", { version: "Majburiy (butun son)" });
    }
    return { expected, input: parseInput(cfg.updateSchema, rest) };
  }

  /**
   * Update with optimistic lock. `rawInput` must contain `version` (int) when the table is versioned.
   * Atomic: UPDATE ... WHERE id AND version; 0 rows → 404 or 409.
   */
  async function update(actor: Actor, id: string, rawInput: unknown): Promise<DTO> {
    can(actor, "update");
    const parsed = parseUpdate(rawInput);
    const out = await deps.db().transaction((tx) => updateIn(tx as Db, actor, id, parsed));
    fire();
    return out;
  }

  async function updateIn(tx: Db, actor: Actor, id: string, { expected, input }: { expected: number | undefined; input: z.output<US> }): Promise<DTO> {
    const ctx = { actor, tx };
    const existing = await findRow(tx, actor, id, false);
    if (!existing) throw new NotFoundError();
    const ex = existing as Record<string, unknown>;
    if (versionCol && ex.version !== expected) throw new ConflictError(undefined, { currentVersion: ex.version });
    const patch = { ...(cfg.prepareUpdate ? await cfg.prepareUpdate(input, existing, ctx) : (input as Record<string, unknown>)) } as Record<string, unknown>;
    for (const k of ["id", "version", "createdAt", "deletedAt"]) delete patch[k];
    for (const k of Object.keys(patch)) if (patch[k] === undefined) delete patch[k];
    const set: Record<string, unknown> = { ...patch };
    if (updatedCol) set.updatedAt = new Date();
    if (versionCol) set.version = sql`${versionCol} + 1`;
    const where = [eq(idCol, id)];
    if (versionCol) where.push(eq(versionCol, expected!));
    if (deletedCol) where.push(isNull(deletedCol));
    const [row] = (await tx.update(tbl).set(set as never).where(and(...where)).returning()) as Row[];
    if (!row) throw new ConflictError(undefined, { currentVersion: ex.version }); // concurrent change between read and write
    await cfg.afterWrite?.("update", row, existing, ctx);
    const d = diff(ex, row as Record<string, unknown>);
    await deps.audit({ actor: actor.userId, action: `${cfg.entity}.update`, entity: cfg.entity, entityId: id, ...d, ip: actor.ip ?? null }, tx);
    return toDTO(row, actor);
  }

  async function setDeleted(actor: Actor, id: string, deleted: boolean, version?: number): Promise<DTO> {
    can(actor, "delete");
    if (!deletedCol) throw new Error(`crud(${cfg.entity}): no deletedAt column`);
    const out = await deps.db().transaction((tx) => setDeletedIn(tx as Db, actor, id, deleted, version));
    fire();
    return out;
  }

  async function setDeletedIn(tx: Db, actor: Actor, id: string, deleted: boolean, version?: number): Promise<DTO> {
    const ctx = { actor, tx };
    const existing = await findRow(tx, actor, id, true);
    if (!existing) throw new NotFoundError();
    const ex = existing as Record<string, unknown>;
    if ((ex.deletedAt != null) === deleted) throw new NotFoundError();
    if (versionCol && version !== undefined && ex.version !== version) throw new ConflictError(undefined, { currentVersion: ex.version });
    const set: Record<string, unknown> = { deletedAt: deleted ? new Date() : null };
    if (updatedCol) set.updatedAt = new Date();
    if (versionCol) set.version = sql`${versionCol} + 1`;
    const where = [eq(idCol, id)];
    if (versionCol) where.push(eq(versionCol, ex.version));
    const [row] = (await tx.update(tbl).set(set as never).where(and(...where)).returning()) as Row[];
    if (!row) throw new ConflictError(undefined, { currentVersion: ex.version });
    const op: Op = deleted ? "delete" : "restore";
    await cfg.afterWrite?.(op, row, existing, ctx);
    await deps.audit(
      { actor: actor.userId, action: `${cfg.entity}.${op}`, entity: cfg.entity, entityId: id, before: { deletedAt: ex.deletedAt }, after: { deletedAt: (row as Record<string, unknown>).deletedAt }, ip: actor.ip ?? null },
      tx,
    );
    return toDTO(row, actor);
  }

  /** Prefixes field errors with `items.<i>.` so a bulk failure points at the offending row. */
  function atIndex(e: unknown, i: number): unknown {
    if (e instanceof ValidationError) return new ValidationError(e.message, Object.fromEntries(Object.entries(e.fields ?? { _: e.message }).map(([k, v]) => [`items.${i}.${k}`, v])));
    if (e instanceof NotFoundError) return new NotFoundError(`${i + 1}-yozuv topilmadi`);
    if (e instanceof ConflictError) return new ConflictError(`${i + 1}-yozuv boshqa foydalanuvchi tomonidan o'zgartirilgan`, { ...(e.details ?? {}), index: i });
    return e;
  }

  /** All-or-nothing bulk update in ONE transaction. Each item: `{ id, version, ...patch }`. */
  async function bulkUpdate(actor: Actor, items: unknown): Promise<DTO[]> {
    can(actor, "update");
    if (!Array.isArray(items) || items.length === 0 || items.length > 200) throw new ValidationError("Ro'yxat noto'g'ri", { items: "1–200 ta yozuv" });
    const parsed = items.map((it, i) => {
      const id = (it as { id?: unknown })?.id;
      if (typeof id !== "string" || !UUID_RE.test(id)) throw new ValidationError("Ro'yxat noto'g'ri", { [`items.${i}.id`]: "Identifikator noto'g'ri" });
      try {
        return { id, p: parseUpdate(it) };
      } catch (e) {
        throw atIndex(e, i);
      }
    });
    if (new Set(parsed.map((x) => x.id)).size !== parsed.length) throw new ValidationError("Ro'yxat noto'g'ri", { items: "Takrorlangan yozuvlar" });
    const res = await deps.db().transaction(async (tx) => {
      const out: DTO[] = [];
      for (let i = 0; i < parsed.length; i++) {
        try {
          out.push(await updateIn(tx as Db, actor, parsed[i].id, parsed[i].p));
        } catch (e) {
          throw atIndex(e, i);
        }
      }
      return out;
    });
    fire();
    return res;
  }

  /** All-or-nothing bulk soft delete. Items: `{ id, version? }` or plain ids. */
  async function bulkRemove(actor: Actor, items: unknown): Promise<DTO[]> {
    can(actor, "delete");
    if (!deletedCol) throw new Error(`crud(${cfg.entity}): no deletedAt column`);
    if (!Array.isArray(items) || items.length === 0 || items.length > 200) throw new ValidationError("Ro'yxat noto'g'ri", { items: "1–200 ta yozuv" });
    const list = items.map((it, i) => {
      const o = typeof it === "string" ? { id: it } : (it as { id?: unknown; version?: unknown });
      if (typeof o?.id !== "string" || !UUID_RE.test(o.id)) throw new ValidationError("Ro'yxat noto'g'ri", { [`items.${i}.id`]: "Identifikator noto'g'ri" });
      if (o.version !== undefined && !Number.isInteger(o.version)) throw new ValidationError("Ro'yxat noto'g'ri", { [`items.${i}.version`]: "Butun son bo'lishi kerak" });
      return { id: o.id, version: o.version as number | undefined };
    });
    if (new Set(list.map((x) => x.id)).size !== list.length) throw new ValidationError("Ro'yxat noto'g'ri", { items: "Takrorlangan yozuvlar" });
    const res = await deps.db().transaction(async (tx) => {
      const out: DTO[] = [];
      for (let i = 0; i < list.length; i++) {
        try {
          out.push(await setDeletedIn(tx as Db, actor, list[i].id, true, list[i].version));
        } catch (e) {
          throw atIndex(e, i);
        }
      }
      return out;
    });
    fire();
    return res;
  }

  /** Sets sortOrder = index for the given ids. One audit entry. Rows not in `ids` keep their sortOrder. */
  async function reorder(actor: Actor, ids: string[]): Promise<void> {
    can(actor, "update");
    const sortCol = cols.sortOrder as PgColumn | undefined;
    if (!sortCol) throw new Error(`crud(${cfg.entity}): no sortOrder column`);
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500 || new Set(ids).size !== ids.length || ids.some((x) => typeof x !== "string" || !UUID_RE.test(x))) {
      throw new ValidationError("Tartib ro'yxati noto'g'ri", { ids: "Takrorlanmas identifikatorlar ro'yxati (1–500)" });
    }
    await deps.db().transaction(async (tx) => {
      const where = [inArray(idCol, ids), ...baseConds(actor)];
      if (deletedCol) where.push(isNull(deletedCol));
      const visible = await tx.select({ id: idCol }).from(tbl).where(and(...where));
      if (visible.length !== ids.length) throw new NotFoundError("Ba'zi yozuvlar topilmadi");
      for (let i = 0; i < ids.length; i++) {
        const set: Record<string, unknown> = { sortOrder: i };
        if (updatedCol) set.updatedAt = new Date();
        if (versionCol) set.version = sql`${versionCol} + 1`;
        await tx.update(tbl).set(set as never).where(eq(idCol, ids[i]));
      }
      await deps.audit({ actor: actor.userId, action: `${cfg.entity}.reorder`, entity: cfg.entity, entityId: null, after: { ids }, ip: actor.ip ?? null }, tx as Db);
    });
    fire();
  }

  return {
    entity: cfg.entity,
    resource: cfg.resource,
    sortable: Object.keys(cfg.sortable),
    filterable: [...Object.keys(cfg.filterable ?? {}), ...Object.keys(cfg.customFilters ?? {})],
    defaultSort: cfg.defaultSort,
    hasSoftDelete: !!deletedCol,
    list,
    get,
    getRow,
    create,
    update,
    remove: (actor: Actor, id: string, version?: number) => setDeleted(actor, id, true, version),
    restore: (actor: Actor, id: string) => setDeleted(actor, id, false),
    bulkUpdate,
    bulkRemove: deletedCol ? bulkRemove : undefined,
    /** internal: update inside an existing transaction (permission must be checked by the caller) */
    updateIn: (tx: Db, actor: Actor, id: string, raw: unknown) => updateIn(tx, actor, id, parseUpdate(raw)),
    /** undefined when the table has no sortOrder column */
    reorder: cols.sortOrder ? reorder : undefined,
    /** internal: row lookup inside an existing transaction (no permission check) */
    findRow,
  };
}

export type CrudService<T extends PgTable, CS extends z.ZodType, US extends z.ZodType, DTO> = ReturnType<typeof createCrudService<T, CS, US, DTO>>;
