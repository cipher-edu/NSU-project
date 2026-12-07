/**
 * CLI skriptlar (migrate, seed) uchun ulanish. `src/db/client.ts` "server-only" bo'lgani uchun bu yerda alohida.
 * DATABASE_URL bo'lsa — PostgreSQL (pg), aks holda PGlite (PGLITE_DIR yoki .data/pglite).
 * Diqqat: PGlite bitta jarayonli — migrate/seed vaqtida `npm run dev` ni to'xtating.
 */
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "../schema";

export type Schema = typeof schema;
/** pg va PGlite uchun umumiy tip (tranzaksiya ham mos keladi). */
export type CliDb = PgDatabase<PgQueryResultHKT, Schema>;
export type Opened = { db: CliDb; kind: "pg" | "pglite"; close: () => Promise<void> };

/** .env.local, keyin .env (mavjud muhit o'zgaruvchilari ustun — loadEnvFile ularni almashtirmaydi). */
export function loadEnv() {
  for (const f of [".env.local", ".env"]) {
    try {
      process.loadEnvFile?.(f);
    } catch {
      /* fayl yo'q — muhit o'zgaruvchilari ishlatiladi */
    }
  }
}

export async function openDb(): Promise<Opened> {
  loadEnv();
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: url, max: 4 });
    return { db: drizzlePg(pool, { schema }) as unknown as CliDb, kind: "pg", close: () => pool.end() };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR || ".data/pglite";
  const client = new PGlite(dir);
  await client.waitReady;
  return { db: drizzlePglite(client, { schema }) as unknown as CliDb, kind: "pglite", close: () => client.close() };
}
