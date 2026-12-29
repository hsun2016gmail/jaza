import { expect, type Page } from "@playwright/test";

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

/** داخل النظام: رأس الصفحة يظهر بعد الدخول فقط. */
export const signedIn = (page: Page) => expect(page.getByRole("banner")).toBeVisible();

/** يفتح صفحة من قائمة المالك: القسم ثم الصفحة. في الجوال القائمة ورا زر. */
export async function go(page: Page, ...names: string[]) {
  await signedIn(page);
  const button = page.getByRole("button", { name: "القائمة", exact: true });
  if (await button.isVisible()) await button.click();
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  const last = names.pop()!;
  for (const name of names) {
    const group = nav.getByRole("button", { name });
    if ((await group.getAttribute("aria-expanded")) === "false") await group.click();
  }
  await nav.getByRole("link", { name: last, exact: true }).click();
}
