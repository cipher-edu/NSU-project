import { test, expect } from "@playwright/test";
import { clickSave, dialog, expectToast, gotoReady, newRolePage } from "./helpers";

// 1×1 transparent PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

test("media: upload a small PNG, set alt text, delete it", async ({ browser }) => {
  const { ctx, page } = await newRolePage(browser, "qa.editor");
  const stamp = Date.now().toString(36);
  const alt = `QA-alt-${stamp}`;
  await gotoReady(page, "/media?sort=-createdAt");
  await page.locator('input[type="file"]').first().setInputFiles({ name: `qa-e2e-${stamp}.png`, mimeType: "image/png", buffer: PNG });
  await expectToast(page, /1 ta fayl yuklandi/);
  await page.reload();
  const first = page.locator("tbody tr").first();
  await expect(first).toContainText("alt yo'q");
  await expect(first).toContainText("1×1");

  await first.getByRole("button", { name: "Tahrirlash" }).click();
  const d = dialog(page);
  await d.getByLabel("Alt matn (uz)").fill(alt);
  await d.getByLabel("Papka").fill("QA-e2e");
  await clickSave(page, d);
  await expect(d).toBeHidden();
  const row = page.locator("tbody tr").filter({ hasText: alt });
  await expect(row).toBeVisible();

  await row.getByRole("button", { name: "O'chirish" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "O'chirish" }).click();
  await expect(page.locator("tbody tr").filter({ hasText: alt })).toHaveCount(0);
  await ctx.close();
});
