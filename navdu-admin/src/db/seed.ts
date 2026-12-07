/**
 * `npm run db:seed` — NavDU sayti kontenti bilan to'ldirish (idempotent).
 * 1) migratsiyalarni qo'llaydi, 2) SEED_SOURCE_DIR (standart ../navdu-web) JSON fayllarini o'qiydi (faqat o'qish),
 * 3) kalit bo'yicha upsert. Admin tahrirlagan yozuvlar (version > 1) ustiga yozilmaydi; `--force` — majburan yangilash
 * (telegram.notify bundan mustasno — hech qachon ustidan yozilmaydi).
 * Foydalanuvchilar YARATILMAYDI (owner: `npm run db:owner`).
 */
import { getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { runMigrations } from "./migrate";
import { openDb } from "./seed/connect";
import { loadNavduData } from "./seed/source";
import { seedNavigation, seedNews, seedPages, seedPrograms, seedSettings, seedUiStrings } from "./seed/content";
import { seedMedia } from "./seed/media";

async function main() {
  const o = await openDb();
  try {
    await runMigrations(o);
    const d = loadNavduData();
    console.log(`[seed] manba: ${d.dir}`);
    const res: Record<string, number> = {};
    await o.db.transaction(async (tx) => {
      res.settings = await seedSettings(tx, d);
      res.pages = await seedPages(tx, d);
      res.navigation = await seedNavigation(tx, d);
      res.ui_strings = await seedUiStrings(tx, d);
      res.news = await seedNews(tx, d);
      res.programs = await seedPrograms(tx, d);
      res.media = await seedMedia(tx);
    });
    console.log(`[seed] manbadan: ${Object.entries(res).map(([k, v]) => `${k}=${v}`).join(", ")}`);

    const tables = (Object.values(schema) as unknown[]).filter((v) => is(v, PgTable)) as PgTable[];
    const counts: [string, number][] = [];
    for (const tb of tables) {
      const [r] = await o.db.select({ n: sql<number>`count(*)::int` }).from(tb);
      counts.push([getTableName(tb), Number(r.n)]);
    }
    counts.sort((a, b) => a[0].localeCompare(b[0]));
    console.log(`[seed] OK (${o.kind})`);
    console.table(Object.fromEntries(counts));
  } finally {
    await o.close();
  }
}

main().catch((e) => {
  console.error("[seed] xato:", e instanceof Error ? (e.stack ?? e.message) : e);
  process.exit(1);
});
