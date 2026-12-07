import { readFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { expect, type Page, type Browser } from "@playwright/test";

export const BASE = "http://localhost:3200";
export const ACCOUNTS_FILE =
  process.env.E2E_ACCOUNTS ?? "/private/tmp/claude-501/s/379584054988/scratchpad/qa/test-accounts.json";
export const STATE_DIR = process.env.E2E_STATE_DIR ?? "/tmp/karvon-e2e/auth";
mkdirSync(STATE_DIR, { recursive: true });

export type Role = "qa.owner" | "qa.admin" | "qa.zarafshan" | "qa.gullar" | "qa.operator" | "qa.editor";

export function password(login: Role): string {
  const d = JSON.parse(readFileSync(ACCOUNTS_FILE, "utf8")) as Record<string, { password: string }>;
  return d[login].password;
}

export const statePath = (login: string) => path.join(STATE_DIR, `${login}.json`);

/** Unique test-data marker (QA- prefix per QA-ENV.md). */
export const qaName = (what: string) => `QA-${what}-${Date.now().toString(36)}`;

export async function fillLogin(page: Page, login: string, pass: string) {
  await page.goto("/login");
  await page.locator("#login").fill(login);
  await page.locator("#password").fill(pass);
  await page.getByRole("button", { name: "Kirish" }).click();
}

export async function loginAs(page: Page, login: Role) {
  await fillLogin(page, login, password(login));
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
}

export async function newRolePage(browser: Browser, login: Role, viewport?: { width: number; height: number }) {
  const ctx = await browser.newContext({ storageState: statePath(login), baseURL: BASE, ...(viewport ? { viewport } : {}) });
  return { ctx, page: await ctx.newPage() };
}

/** Toast region (D1 ToastProvider): role=status (success/info) or role=alert (error). */
export async function expectToast(page: Page, text: string | RegExp) {
  await expect(page.locator(".mk-toast").filter({ hasText: text }).first()).toBeVisible();
}

/** Most recently opened drawer / dialog. */
export const dialog = (page: Page) => page.getByRole("dialog").last();

/** Wait for client hydration-ish: network quiet after navigation. */
export async function gotoReady(page: Page, url: string) {
  await page.goto(url);
  await page.waitForLoadState("networkidle");
}

/** No horizontal scroll at the current viewport (tolerance 1px). */
export async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

/**
 * Click a drawer's "Saqlash". Waits for toasts to go away first: the toast stack (bottom-right)
 * overlaps the drawer footer's Save button and intercepts clicks (T2-06).
 */
export async function clickSave(page: Page, scope = dialog(page), name = "Saqlash") {
  await expect(page.locator(".mk-toast")).toHaveCount(0, { timeout: 15_000 });
  await scope.getByRole("button", { name, exact: true }).click();
}
