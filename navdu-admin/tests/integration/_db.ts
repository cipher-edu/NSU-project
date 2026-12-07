/**
 * T1 integration harness: in-memory PGlite + real B1 migrations (drizzle/), real B2 rbac + audit,
 * real B3 services. Only `server-only`, `db/client` and Telegram notify are replaced.
 *
 * Usage (top of each test file — vi.mock is hoisted, paths are relative to the test file):
 *   vi.mock("server-only", () => ({}));
 *   vi.mock("../../src/db/client", async () => (await import("./_db")).createTestDbModule());
 *   vi.mock("../../src/server/services/notify", () => ({ notifyNewOrder: vi.fn(async () => {}), notifyNewLead: vi.fn(async () => {}) }));
 */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import * as schema from "../../src/db/schema";

export async function createTestDbModule() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../drizzle") });
  return { db, __client: client };
}
