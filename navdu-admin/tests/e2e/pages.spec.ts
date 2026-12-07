import { test, expect, type Page } from "@playwright/test";
import { clickSave, dialog, expectToast, gotoReady, newRolePage } from "./helpers";

/** Page builder as the editor persona (qa.editor): create QA page, edit a block, save draft, publish, restore a version. */
test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);
const TITLE = `QA-sahifa-${stamp}`;
const SLUG = `/qa-e2e-${stamp}`;
const V1 = `QA matn v1 ${stamp}`;
const V2 = `QA matn v2 ${stamp}`;
let page: Page;

const statusBar = () => page.locator("div.sticky").first();
const bodyField = () => page.getByLabel("Matn (uz)");

test.beforeAll(async ({ browser }) => {
  ({ page } = await newRolePage(browser, "qa.editor"));
});
// Cleanup runs even if a step failed: bulk-delete every QA-sahifa-* page.
test.afterAll(async () => {
  await gotoReady(page, "/pages?q=QA-sahifa-");
  const rows = page.locator("tbody tr").filter({ hasText: "QA-sahifa-" });
  if ((await rows.count()) > 0) {
    await page.getByLabel("Hammasini tanlash").check();
    const del = page.getByRole("button", { name: "O'chirish" });
    if ((await del.count()) > 0) {
      await del.first().click();
      await page.getByRole("alertdialog").getByRole("button").last().click();
      await expect(rows).toHaveCount(0);
    } else console.warn("editor has no pages.delete — QA pages left in QA DB");
  }
  await page.context().close();
});

test("create a QA page", async () => {
  await gotoReady(page, "/pages");
  await page.getByRole("button", { name: "+ Sahifa" }).click();
  const d = dialog(page);
  await d.getByLabel("Sarlavha (uz)").fill(TITLE);
  await d.getByLabel("Yo'l (URL)").fill(SLUG);
  await clickSave(page, d);
  await expect(page).toHaveURL(/\/pages\/[^/?]+$/, { timeout: 20_000 });
  await expect(statusBar()).toContainText(SLUG);
});

test("add a text block, edit it and save the draft", async () => {
  await page.getByRole("button", { name: "Qo'shish +" }).click();
  const d = dialog(page);
  await expect(d).toContainText("Blok qo'shish");
  await d.locator("button").filter({ hasText: /^\W*Matn$/ }).click();
  await expect(bodyField()).toBeVisible();
  await bodyField().fill(V1);
  const save = page.getByRole("button", { name: "Qoralama saqlash" });
  await expect(save).toBeEnabled();
  await save.click();
  await expectToast(page, "Qoralama saqlandi");
  await expect(save).toBeDisabled();
});

test("publish", async () => {
  await page.getByRole("button", { name: "E'lon qilish" }).first().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "E'lon qilish" }).click();
  await expectToast(page, "Sahifa e'lon qilindi");
  await expect(statusBar()).toContainText("E'lon qilingan");
});

test("edit again → 'O'zgarish bor', then restore the published version", async () => {
  await page.getByRole("list", { name: "Bloklar" }).getByRole("button").filter({ hasText: "Matn" }).first().click();
  await bodyField().fill(V2);
  await page.getByRole("button", { name: "Qoralama saqlash" }).click();
  await expectToast(page, "Qoralama saqlandi");
  await page.reload();
  await expect(statusBar()).toContainText("O'zgarish bor");

  await page.getByRole("button", { name: "Versiyalar" }).click();
  const d = dialog(page);
  await expect(d).toContainText("Versiyalar tarixi");
  const published = d.locator("li").filter({ hasText: "E'lon qilingan" }).first();
  await expect(published).toBeVisible();
  await published.getByRole("button", { name: "Tiklash" }).click();
  await expectToast(page, "Versiya qoralamaga tiklandi");
  await page.keyboard.press("Escape");
  await page.getByRole("list", { name: "Bloklar" }).getByRole("button").filter({ hasText: "Matn" }).first().click();
  // T2-05: the open block form keeps showing the pre-restore text until reload
  await expect.soft(bodyField(), "form should show restored text without reload").toHaveValue(V1, { timeout: 3_000 });
  await page.reload();
  await page.getByRole("list", { name: "Bloklar" }).getByRole("button").filter({ hasText: "Matn" }).first().click();
  await expect(bodyField()).toHaveValue(V1);
});
