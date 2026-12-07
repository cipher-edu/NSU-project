import { test, expect } from "@playwright/test";
import { clickSave, dialog, expectToast, gotoReady, newRolePage } from "./helpers";

// Documentation range IP (RFC 5737) — never our own address, so the QA server stays reachable.
const IP = `203.0.113.${(Date.now() % 200) + 20}`;

test("security: block and unblock an IP", async ({ browser }) => {
  const { ctx, page } = await newRolePage(browser, "qa.owner");
  await gotoReady(page, "/security?tab=blocks");
  await page.getByRole("button", { name: "+ Bloklash" }).first().click();
  const d = dialog(page);
  await expect(d).toContainText("IP ni bloklash");
  await d.getByLabel("IP manzil").fill(IP);
  await d.getByLabel("Muddat (daqiqa)").fill("5");
  await d.getByLabel("Sabab").fill("QA e2e test");
  await clickSave(page, d, "Bloklash");
  await expectToast(page, "IP bloklandi");
  const row = page.locator("tbody tr").filter({ hasText: IP });
  await expect(row).toBeVisible();

  await row.getByRole("button", { name: "Blokdan chiqarish" }).click();
  await page.getByRole("alertdialog").getByRole("button").last().click();
  await expectToast(page, "Blokdan chiqarildi");
  await expect(page.locator("tbody tr").filter({ hasText: IP })).toHaveCount(0);
  await ctx.close();
});
