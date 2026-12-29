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

const API = "http://localhost:54321";
export const PASSWORD = "jaza-test-1";

/** طلب للخادم المحلي بالمفتاح السري المحلي، لتجهيز بيانات شهر سابق ما تقدر الشاشات تسجّلها. */
export async function api(path: string, body: unknown, method = "POST") {
  const r = await fetch(API + path, {
    method,
    headers: { apikey: "sb_secret_local", "content-type": "application/json", prefer: "return=representation" },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${path}: ${r.status} ${text}`);
  return JSON.parse(text);
}
