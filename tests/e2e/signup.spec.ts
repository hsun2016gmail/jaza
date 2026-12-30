import { expect, test } from "@playwright/test";
import { fits, go, login } from "./helpers";

test("من صفحة التعريف إلى أول فرع بدون تدخل أحد، ثم المدير يغيّر كلمة المرور", async ({ page, browser }) => {
  test.setTimeout(40_000);
  const id = Math.random().toString(36).slice(2, 8);
  const email = `${id}@example.com`;
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("كاشير محلك من جوالك");
  const plans = page.getByRole("region", { name: "الباقات والأسعار" });
  for (const price of ["99", "149", "199"]) await expect(plans.getByText(price, { exact: true })).toBeVisible();
  await expect(plans.getByText(/^أو 990\sر\.س للسنة$/)).toBeVisible();
  expect(await fits(page)).toBe(true);
  const contact = page.getByRole("link", { name: "اسألنا بالواتساب" });
  await expect(contact).toHaveAttribute("href", /^https:\/\/wa\.me\/9665\d{8}\?text=/);
  await page.getByRole("link", { name: "ابدأ تجربتك المجانية" }).first().click();
  await expect(page.getByRole("heading", { name: "تجربة مجانية 14 يوماً" })).toBeVisible();
  expect(await fits(page)).toBe(true);

  const start = () => page.getByRole("button", { name: "ابدأ التجربة" }).click();
  const values = { "اسم المنشأة": `صالون ${id}`, "اسمك": "فهد", "جوالك": "0501234567", "بريدك": email, "كلمة المرور": "first-pass-1" };
  await start();
  await expect(page.getByText("اختر نشاطك", { exact: true }).last()).toBeVisible();
  await page.getByLabel("النشاط").selectOption({ label: "صيانة" });
  for (const [label, value] of Object.entries(values)) await page.getByLabel(label, { exact: true }).fill(value);
  for (const [label, wrong, message] of [
    ["جوالك", "123", "رقم الجوال غير صحيح"],
    ["كلمة المرور", "short", "كلمة المرور لازم 8 أحرف أو أكثر"],
    ["بريدك", "owner@example.com", "هذا البريد مستخدم لحساب ثاني"],
  ] as const) {
    await page.getByLabel(label, { exact: true }).fill(wrong);
    await start();
    await expect(page.getByText(message)).toBeVisible();
    await page.getByLabel(label, { exact: true }).fill(values[label]);
  }
  await start();
  await expect(page.getByText("فهد، المالك")).toBeVisible();
  await expect(page.getByText("تجربة مجانية، آخر يوم:")).toBeVisible();
  await expect(page.getByRole("link", { name: "أضف الفنيين" })).toBeVisible(); // خطوات التجهيز
  await page.goto("/sell");
  await expect(page.getByText("ثم المنتجات والخدمات، ثم الفنيين")).toBeVisible(); // كلمات نشاطه
  await expect(page.getByRole("link", { name: "أضف فرعاً" })).toBeVisible();
  await expect(page.getByRole("link", { name: "المشتركون" })).toHaveCount(0);
  // الأمثلة من نشاطه، مو أمثلة كوفي
  for (const [path, example] of [["/manage/services/new", "سباكة، كهرباء"], ["/stock/new", "أفياش، لمبات"], ["/stock", "أفياش، لمبات"], ["/manage/loyalty", "زيارة مجانية"], ["/expenses/new", "أدوات وقطع"]]) {
    await page.goto(path);
    if (path === "/manage/loyalty") await page.getByRole("radio", { name: /أختام/ }).check();
    await expect(page.getByRole("main")).toContainText(example);
    await expect(page.getByRole("main")).not.toContainText(/قهوة|حليب|بن،|شفرات/);
    expect(await fits(page)).toBe(true);
  }
  await page.goto("/");
  // المسجّل يشوف التعريف، وزره يفتح لوحته
  await expect(page.getByRole("heading", { name: "وش يسوي لك؟" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ابدأ تجربتك المجانية" })).toHaveCount(0);
  expect(await fits(page)).toBe(true);
  await page.getByRole("link", { name: "افتح لوحتك" }).first().click();
  await expect(page).toHaveURL("/home");

  const admin = await (await browser.newContext()).newPage();
  await login(admin, "owner");
  await go(admin, "إدارة جازة HQ");
  await admin.getByRole("link", { name: "المشتركون" }).click();
  const row = admin.getByRole("listitem").filter({ hasText: `صالون ${id}` });
  await expect(row).toContainText("سجّل بنفسه");
  await row.click();
  await expect(admin.getByRole("link", { name: "+966501234567" })).toBeVisible();
  await admin.getByLabel("كلمة مرور جديدة للمالك").fill("second-pass-2");
  await admin.getByLabel("آخر يوم في التجربة").fill("2026-01-01");
  await admin.getByRole("button", { name: "حفظ" }).click();
  await expect(row).toContainText("انتهت التجربة");

  const again = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await login(again, email, "first-pass-1");
  await expect(again.getByText("البريد أو كلمة المرور غير صحيحة")).toBeVisible();
  await login(again, email, "second-pass-2");
  await expect(again.getByRole("link", { name: "فعّل اشتراكك بالواتساب" })).toHaveAttribute("href", /^https:\/\/wa\.me\/9665/);
  expect(await fits(again)).toBe(true);
});

test("التسجيل الآلي ينرفض، والشروط مفتوحة للكل", async ({ page }) => {
  await page.goto("/signup");
  await page.getByRole("link", { name: "الشروط والخصوصية" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "الشروط والخصوصية" })).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.goto("/signup");
  for (const [label, value] of [["اسم المنشأة", "آلي"], ["اسمك", "آلي"], ["جوالك", "0501234567"], ["بريدك", "bot@example.com"], ["كلمة المرور", "first-pass-1"]])
    await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByLabel("النشاط").selectOption("other");
  await page.locator('input[name="website"]').evaluate((el: HTMLInputElement) => (el.value = "http://spam.example"));
  await page.getByRole("button", { name: "ابدأ التجربة" }).click();
  await expect(page.getByText("ما اكتمل التسجيل")).toBeVisible();
  await login(page, "bot", "first-pass-1");
  await expect(page.getByText("البريد أو كلمة المرور غير صحيحة")).toBeVisible();
});
