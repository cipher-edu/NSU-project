import "server-only";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

/** pg va PGlite uchun bitta umumiy tip (union emas) — `.returning({...})`, tranzaksiyalar ikkalasida bir xil tiplanadi. */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * Production: DATABASE_URL (PostgreSQL). Lokal ishlab chiqish: PGlite (Node ichidagi Postgres, .data/pglite).
 * Ikkalasida ham SQL dialekti bir xil — PostgreSQL.
 */
function create(): DB {
  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Pool } = require("pg") as typeof import("pg");
    const pool = new Pool({
      connectionString: url,
      max: 10,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000,
    });
    pool.on("error", (err: Error) => {
      console.error("[db] pool error:", err.message);
    });
    return drizzlePg(pool, { schema }) as unknown as DB;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL sozlanmagan — production muhitida PGlite ruxsat etilmaydi");
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require("@electric-sql/pglite") as typeof import("@electric-sql/pglite");
  return drizzlePglite(new PGlite(process.env.PGLITE_DIR || ".data/pglite"), { schema }) as unknown as DB;
}

const g = globalThis as unknown as { __db?: DB };
export const db: DB = g.__db ?? (g.__db = create());
