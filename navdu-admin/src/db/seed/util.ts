import { getTableColumns, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { CliDb } from "./connect";

/**
 * Idempotent upsert. Konflikt bo'lsa — yangilanadi, LEKIN faqat `version = 1` bo'lgan (admin tahrirlamagan) yozuvlar.
 * Admin o'zgartirgan yozuv (version > 1) seed qayta ishlaganda ustiga yozilmaydi. `force: true` — har doim yangilash.
 */
export async function upsert<T extends PgTable>(
  db: CliDb,
  table: T,
  rows: T["$inferInsert"][],
  target: PgColumn | PgColumn[],
  opts: { force?: boolean; targetWhere?: SQL } = {},
): Promise<void> {
  if (!rows.length) return;
  const cols = getTableColumns(table) as Record<string, PgColumn>;
  const keys = new Set<string>();
  for (const r of rows) for (const k of Object.keys(r as object)) keys.add(k);
  const set: Record<string, SQL> = {};
  for (const k of keys) {
    if (k === "id" || k === "createdAt" || k === "version" || !cols[k]) continue;
    set[k] = sql.raw(`excluded."${cols[k].name}"`);
  }
  if (cols.updatedAt) set.updatedAt = sql`now()`;
  const versionCol = cols.version;
  const force = opts.force ?? process.argv.includes("--force");
  const setWhere = !force && versionCol ? sql`${versionCol} = 1` : undefined;
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    await db
      .insert(table)
      .values(chunk as never)
      .onConflictDoUpdate({ target, targetWhere: opts.targetWhere, set: set as never, setWhere });
  }
}

/** key → id xaritasi (bolalar jadvallari uchun FK). */
export async function idMap(db: CliDb, keyCol: PgColumn, idCol: PgColumn, where?: SQL): Promise<Map<string, string>> {
  const q = db.select({ k: keyCol, id: idCol }).from(keyCol.table);
  const rows = (await (where ? q.where(where) : q)) as { k: unknown; id: unknown }[];
  return new Map(rows.map((r) => [String(r.k), String(r.id)]));
}

export function must<V>(m: Map<string, V>, k: string, what: string): V {
  const v = m.get(k);
  if (v === undefined) throw new Error(`seed: ${what} topilmadi: ${k}`);
  return v;
}
