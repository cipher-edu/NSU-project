import { defineConfig, devices } from "@playwright/test";

/**
 * T2 — end-to-end UI tests. Runs ONLY against the QA copy (docs/QA-ENV.md): http://localhost:3200.
 * Sequential (workers: 1): shared QA DB + login rate limit (30 attempts / 15 min per IP).
 * Each role logs in once in global-setup; specs reuse the saved storage state.
 */
export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.ts/,
  globalSetup: "./global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3200",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
  },
  outputDir: process.env.E2E_OUT_DIR ?? "/tmp/karvon-e2e/results",
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } }],
});
