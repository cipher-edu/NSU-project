import { test, expect } from "@playwright/test";
import { gotoReady, newRolePage, type Role } from "./helpers";

for (const role of ["qa.owner", "qa.zarafshan", "qa.operator", "qa.editor"] as Role[]) {
  test(`dashboard renders for ${role}`, async ({ browser }) => {
    const { ctx, page } = await newRolePage(browser, role);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await gotoReady(page, "/");
    await expect(page.getByRole("heading", { name: /Assalomu alaykum/ })).toBeVisible();
    await expect(page.getByText("Statistika yuklanmadi")).toHaveCount(0);
    await expect(page.getByRole("complementary", { name: "Asosiy menyu" })).toBeVisible();
    expect(errors, "uncaught page errors").toEqual([]);
    await ctx.close();
  });
}
