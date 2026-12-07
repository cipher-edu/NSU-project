/** `npm run db:migrate` — drizzle/ dagi migratsiyalarni qo'llaydi (PostgreSQL yoki PGlite). */
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { openDb, type Opened, type Schema } from "./seed/connect";

export async function runMigrations(o: Opened) {
  const migrationsFolder = "drizzle";
  if (o.kind === "pg") await migratePg(o.db as unknown as NodePgDatabase<Schema>, { migrationsFolder });
  else await migratePglite(o.db as unknown as PgliteDatabase<Schema>, { migrationsFolder });
}

async function main() {
  const o = await openDb();
  try {
    await runMigrations(o);
    console.log(`[migrate] OK (${o.kind})`);
  } finally {
    await o.close();
  }
}

if (process.argv[1] && /migrate\.ts$/.test(process.argv[1])) {
  main().catch((e) => {
    console.error("[migrate] xato:", e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
