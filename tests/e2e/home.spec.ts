import { expect, test } from "@playwright/test";

test("الصفحة الأولى عربية من اليمين وما تتعدى عرض الشاشة", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page).toHaveTitle("كاشير جازة");
  await expect(page.getByRole("heading", { name: "كاشير جازة" })).toBeVisible();
  // يتأكد أن تنسيقات Tailwind وصلت فعلاً
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 248, 242)");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
  expect(errors).toEqual([]);
});
