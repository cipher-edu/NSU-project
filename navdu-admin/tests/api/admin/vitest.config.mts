import { defineConfig } from "vitest/config";
import path from "node:path";

/**
 * API contract tests against the running QA server (http://localhost:3200).
 * Run: `npm run test:api`. Files are named *.contract.ts so the plain `npm test` (unit, in-memory) never picks them up.
 */
const root = path.resolve(__dirname, "../../..");
export default defineConfig({
  root,
  resolve: { alias: { "@": path.join(root, "src") } },
  test: {
    include: ["tests/api/**/*.contract.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
