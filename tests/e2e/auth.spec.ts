import { expect, test } from "@playwright/test";
import { fits, login } from "./helpers";

test("غير المسجل يتحول لصفحة الدخول، وهي عربية من اليمين", async ({ page }) => {
  await page.goto("/sell");
  await expect(page).toHaveURL("/login");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(247, 244, 241)");
  expect(await fits(page)).toBe(true);
});

test("المالك يشوف كل فروعه، ولا يشوف فروع غيره", async ({ page }) => {
  await login(page, "owner");
  await expect(page).toHaveURL("/home");
  await expect(page.getByText("أبو فهد، المالك")).toBeVisible();
  await page.goto("/sell");
  await expect(page.getByRole("navigation", { name: "اختر الفرع" }).getByRole("link")).toHaveText(["فرع العليا", "فرع النرجس"].sort());
  expect(await fits(page)).toBe(true);
});

for (const [name, title, branch] of [
  ["cashier1", "سالم، كاشير فرع العليا", "فرع العليا"],
  ["cashier2", "ماجد، كاشير فرع النرجس", "فرع النرجس"],
]) {
  test(`${name} يدخل على فرعه فقط`, async ({ page }) => {
    await login(page, name);
    await expect(page.getByText(title)).toBeVisible();
    await expect(page.getByRole("heading", { name: `عملية جديدة في ${branch}` })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "اختر الفرع" })).toHaveCount(0);
  });
}

test("كلمة المرور الغلط تعطي رسالة عربية ويبقى البريد مكتوباً", async ({ page }) => {
  await login(page, "owner", "wrong-password");
  await expect(page.getByText("البريد أو كلمة المرور غير صحيحة")).toBeVisible();
  await expect(page.getByLabel("البريد")).toHaveValue("owner@example.com");
  await page.goto("/sell");
  await expect(page).toHaveURL("/login");
});

for (const name of ["stopped", "stranger"]) {
  test(`الحساب ${name} (موقوف أو بدون صالون) ما يدخل`, async ({ page }) => {
    await login(page, name);
    await expect(page.getByRole("heading", { name: "حسابك غير مفعّل" })).toBeVisible();
    await page.goto("/home");
    await expect(page).toHaveURL("/no-access");
    await page.getByRole("button", { name: "خروج" }).click();
    await expect(page).toHaveURL("/login");
  });
}

test("الدخول يبقى بعد التحديث، والخروج ينهيه", async ({ page }) => {
  await login(page, "cashier1");
  await expect(page.getByText("سالم، كاشير")).toBeVisible();
  await page.reload();
  await expect(page.getByText("سالم، كاشير")).toBeVisible();
  await page.goto("/login");
  await expect(page).toHaveURL("/sell");
  await page.getByRole("button", { name: "خروج" }).click();
  await expect(page).toHaveURL("/login");
  await page.goto("/sell");
  await expect(page).toHaveURL("/login");
});
