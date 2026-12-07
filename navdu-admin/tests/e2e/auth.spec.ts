import { test, expect } from "@playwright/test";
import { fillLogin, gotoReady, newRolePage, password, dialog } from "./helpers";

/**
 * Auth flows. NOTE: the "lockout → reset → forced change" chain uses qa.admin as the throwaway account
 * (there is no "create user" in UI/API). At the end qa.admin's password is set back to the value in the
 * QA accounts file, so other testers are not affected (its sessions are revoked by the reset, though).
 */
test.describe.configure({ mode: "serial" });

test("unauthenticated visit redirects to /login", async ({ page }) => {
  await page.goto("/orders");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Tizimga kirish" })).toBeVisible();
});

test("login and logout", async ({ page }) => {
  await fillLogin(page, "qa.operator", password("qa.operator"));
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: /Assalomu alaykum/ })).toBeVisible();
  await page.getByRole("button", { name: "Chiqish" }).first().click();
  await expect(page).toHaveURL(/\/login/);
  // session really gone
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
});

test("wrong password shows generic error", async ({ page }) => {
  await fillLogin(page, "qa.operator", "definitely-wrong-password");
  await expect(page.locator("form [role=alert]")).toHaveText(/Login yoki parol noto'g'ri|Juda ko'p urinish/);
  await expect(page).toHaveURL(/\/login/);
});

test("empty fields show per-field errors", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Kirish" }).click();
  await expect(page.getByText("Loginni kiriting")).toBeVisible();
  await expect(page.getByText("Parolni kiriting")).toBeVisible();
});

test("lockout after 5 wrong passwords, owner reset, forced password change", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const target = "qa.admin";
  const original = password(target);

  // 5 wrong attempts → account locked (message stays generic by design: no user enumeration)
  for (let i = 0; i < 5; i++) {
    await fillLogin(page, target, `wrong-${i}-xxxxxxxx`);
    await expect(page.locator("form [role=alert]")).toBeVisible();
  }
  // correct password is now refused
  await fillLogin(page, target, original);
  const alert = page.locator("form [role=alert]");
  await expect(alert).toBeVisible();
  const lockedText = (await alert.textContent()) ?? "";
  test.info().annotations.push({ type: "lockout-message", description: lockedText });
  await expect(page).toHaveURL(/\/login/);

  // owner sees the lock and resets the password
  const { ctx, page: owner } = await newRolePage(browser, "qa.owner");
  await gotoReady(owner, `/users?q=${target}`);
  await owner.locator("tbody").getByText(target, { exact: true }).first().click();
  const d = dialog(owner);
  await expect(d.getByText("Bloklangan")).toBeVisible();
  await d.getByRole("button", { name: "Parolni tiklash" }).click();
  await owner.getByRole("alertdialog").getByRole("button", { name: "Tiklash" }).click();
  const pwBox = owner.getByRole("status").filter({ hasText: "Vaqtinchalik parol" }).locator("code");
  await expect(pwBox).toBeVisible();
  const temp = (await pwBox.textContent())!.trim();
  expect(temp.length).toBeGreaterThanOrEqual(10);
  await ctx.close();

  // login with the temp password → forced to /account/password, other pages redirect back
  await fillLogin(page, target, temp);
  await expect(page).toHaveURL(/\/account\/password/, { timeout: 20_000 });
  await page.goto("/orders");
  await expect(page).toHaveURL(/\/account\/password/);

  // mismatch must be caught. T2-12: it is only checked client-side (onSubmit) — the server action ignores
  // "confirm", so a submit before hydration changes the password anyway. newPassword = original here,
  // so even when the bug fires the shared account ends up with its original password.
  await page.waitForLoadState("networkidle");
  await page.locator("#currentPassword").fill(temp);
  await page.locator("#newPassword").fill(original);
  await page.locator("#confirm").fill(original + "x");
  await page.getByRole("button", { name: "Saqlash" }).click();
  await page.waitForLoadState("networkidle");
  const mismatchSaved = !/\/account\/password/.test(page.url());
  expect.soft(mismatchSaved, "password changed although confirmation did not match").toBe(false);

  if (!mismatchSaved) {
    await expect(page.getByText("Parollar mos emas")).toBeVisible();
    // restore the original password (keeps the shared QA accounts file valid)
    await page.locator("#currentPassword").fill(temp);
    await page.locator("#newPassword").fill(original);
    await page.locator("#confirm").fill(original);
    await page.getByRole("button", { name: "Saqlash" }).click();
    await expect(page).toHaveURL("http://localhost:3200/", { timeout: 20_000 });
  }
  await page.goto("/orders");
  await expect(page).toHaveURL(/\/orders/);
});
