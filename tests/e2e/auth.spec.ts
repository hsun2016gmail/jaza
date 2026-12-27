import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, name: string, password = "jaza-test-1") {
  await page.goto("/login");
  await page.getByLabel("البريد").fill(`${name}@example.com`);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "دخول" }).click();
}
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test("غير المسجل يتحول لصفحة الدخول، وهي عربية من اليمين", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/login");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 248, 242)");
  expect(await fits(page)).toBe(true);
});

test("المالك يشوف كل فروعه، ولا يشوف فروع غيره", async ({ page }) => {
  await login(page, "owner");
  await expect(page.getByText("أبو فهد، المالك")).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveText(["فرع العليا", "فرع النرجس"]);
  expect(await fits(page)).toBe(true);
});

for (const [name, title, branch] of [
  ["cashier1", "سالم، كاشير فرع العليا", "فرع العليا"],
  ["cashier2", "ماجد، كاشير فرع النرجس", "فرع النرجس"],
]) {
  test(`${name} يدخل على فرعه فقط`, async ({ page }) => {
    await login(page, name);
    await expect(page.getByText(title)).toBeVisible();
    await expect(page.getByRole("listitem")).toHaveText([branch]);
  });
}

test("كلمة المرور الغلط تعطي رسالة عربية ويبقى البريد مكتوباً", async ({ page }) => {
  await login(page, "owner", "wrong-password");
  await expect(page.getByText("البريد أو كلمة المرور غير صحيحة")).toBeVisible();
  await expect(page.getByLabel("البريد")).toHaveValue("owner@example.com");
  await page.goto("/");
  await expect(page).toHaveURL("/login");
});

for (const name of ["stopped", "stranger"]) {
  test(`الحساب ${name} (موقوف أو بدون صالون) ما يدخل`, async ({ page }) => {
    await login(page, name);
    await expect(page.getByRole("heading", { name: "حسابك غير مفعّل" })).toBeVisible();
    await page.goto("/");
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
  await expect(page).toHaveURL("/");
  await page.getByRole("button", { name: "خروج" }).click();
  await expect(page).toHaveURL("/login");
  await page.goto("/");
  await expect(page).toHaveURL("/login");
});
