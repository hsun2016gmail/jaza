import type { Page } from "@playwright/test";

export async function login(page: Page, name: string, password = "jaza-test-1") {
  await page.goto("/login");
  await page.getByLabel("البريد").fill(name.includes("@") ? name : `${name}@example.com`);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.getByRole("button", { name: "دخول" }).click();
}

/** الصفحة ما تتعدى عرض الشاشة */
export const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
