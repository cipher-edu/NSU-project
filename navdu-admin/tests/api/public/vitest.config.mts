/**
 * A2 — public API integration tests (route handlers + in-memory PGlite).
 * Run: npx vitest run --config tests/api/public/vitest.config.mts
 * Files are named *.int.ts so the default `npm test` (no "@/" alias) does not pick them up.
 */
import path from "node:path";
import { defineConfig } from "vitest/config";

const root = path.resolve(import.meta.dirname, "../../..");

export default defineConfig({
  root,
  resolve: { alias: { "@": path.join(root, "src") } },
  test: {
    include: ["tests/api/public/**/*.int.ts"],
    environment: "node",
    testTimeout: 30_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
