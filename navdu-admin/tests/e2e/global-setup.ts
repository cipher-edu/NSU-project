import { chromium, expect } from "@playwright/test";
import { existsSync, statSync } from "node:fs";
import { BASE, loginAs, statePath, type Role } from "./helpers";

const ROLES: Role[] = ["qa.owner", "qa.admin", "qa.zarafshan", "qa.gullar", "qa.operator", "qa.editor"];
const FRESH_MS = 60 * 60_000; // reuse a saved session for 1 h to save login attempts (rate limit)

export default async function globalSetup() {
  const browser = await chromium.launch();
  for (const role of ROLES) {
    const file = statePath(role);
    if (existsSync(file) && Date.now() - statSync(file).mtimeMs < FRESH_MS) {
      const ctx = await browser.newContext({ storageState: file, baseURL: BASE });
      const page = await ctx.newPage();
      await page.goto("/");
      const ok = !/\/login/.test(page.url());
      await ctx.close();
      if (ok) continue;
    }
    const ctx = await browser.newContext({ baseURL: BASE });
    const page = await ctx.newPage();
    await loginAs(page, role);
    await expect(page).not.toHaveURL(/account\/password/);
    await ctx.storageState({ path: file });
    await ctx.close();
  }
  await browser.close();
}
