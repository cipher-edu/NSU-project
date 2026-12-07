/**
 * Testlar uchun xotiradagi PGlite + B1 migratsiyalari (drizzle/).
 * Foydalanish (test faylida):
 *   vi.mock("server-only", () => ({}));
 *   vi.mock("../../../src/db/client", async () => (await import("./_testdb")).createTestDbModule());
 */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import * as schema from "../../../src/db/schema";

export async function createTestDbModule() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../drizzle") });
  return { db, __client: client };
}
