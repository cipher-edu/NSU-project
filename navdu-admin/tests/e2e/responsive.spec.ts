import { test, expect } from "@playwright/test";
import { gotoReady, horizontalOverflow, newRolePage } from "./helpers";

/** 390 px (iPhone 12/13/14) — Playwright viewport only. */
const VP = { width: 390, height: 844 };
const PAGES = ["/", "/orders", "/orders?view=table", "/venues", "/shop", "/pages", "/media", "/users", "/security", "/leads"];

for (const url of PAGES) {
  test(`390px: ${url} has no page-level horizontal overflow`, async ({ browser }) => {
    const { ctx, page } = await newRolePage(browser, "qa.owner", VP);
    await gotoReady(page, url);
    await expect(page.getByRole("button", { name: "Menyuni ochish" })).toBeVisible();
    const over = await horizontalOverflow(page);
    expect.soft(over, `${url} overflows by ${over}px`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `/tmp/karvon-e2e/390${url.replace(/[/?=]/g, "_") || "_home"}.png`, fullPage: false });
    await ctx.close();
  });
}

test("390px: mobile nav drawer opens and navigates", async ({ browser }) => {
  const { ctx, page } = await newRolePage(browser, "qa.owner", VP);
  await gotoReady(page, "/");
  await page.getByRole("button", { name: "Menyuni ochish" }).click();
  const nav = page.getByRole("dialog").getByRole("navigation", { name: "Asosiy menyu" });
  // groups are collapsible (accordion) — expand "Savdo" if needed
  const savdo = nav.getByRole("button", { name: /Savdo/ });
  if ((await savdo.count()) && (await savdo.getAttribute("aria-expanded")) === "false") await savdo.click();
  await nav.getByRole("link", { name: "Buyurtmalar" }).click();
  await expect(page).toHaveURL(/\/orders/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await ctx.close();
});

test("390px: order drawer and menu editor are usable", async ({ browser }) => {
  const { ctx, page } = await newRolePage(browser, "qa.owner", VP);
  await gotoReady(page, "/orders");
  await page.getByRole("button", { name: "+ Buyurtma" }).click();
  const d = page.getByRole("dialog").last();
  const box = await d.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(VP.width + 1);
  await expect(d.getByRole("button", { name: "Yaratish" })).toBeInViewport();
  await page.keyboard.press("Escape");

  await gotoReady(page, "/venues");
  await page.locator('main a[href^="/venues/"]').first().click();
  await expect(page).toHaveURL(/\/venues\/[^/]+$/);
  await expect(page.getByText("Kategoriyalar", { exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  const over = await horizontalOverflow(page);
  expect.soft(over, `menu editor overflows by ${over}px`).toBeLessThanOrEqual(1);
  await page.screenshot({ path: "/tmp/karvon-e2e/390_menu_editor.png" });
  await ctx.close();
});
