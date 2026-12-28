import { expect, test, type Page } from "@playwright/test";
import { fits, login } from "./helpers";

// كل تشغيل يستخدم أسماء جديدة في منشأة "صالون آخر"، فما يأثر على بقية الاختبارات.
const unique = (name: string) => `${name} ${Math.random().toString(36).slice(2, 8)}`;
const save = (page: Page) => page.getByRole("button", { name: "حفظ" }).click();
const row = (page: Page, name: string) => page.getByRole("listitem").filter({ hasText: name });
const signedIn = (page: Page) => expect(page.getByRole("button", { name: "خروج" })).toBeVisible();

async function owner(page: Page) {
  await login(page, "other");
  await expect(page.getByText("مالك آخر، المالك")).toBeVisible();
}
async function add(page: Page, section: string, fields: Record<string, string>, branch?: string) {
  await page.goto(`/manage/${section}/new`);
  for (const [label, value] of Object.entries(fields)) await page.getByLabel(label, { exact: true }).fill(value);
  if (branch) await page.getByLabel("الفرع", { exact: true }).selectOption({ label: branch });
  await save(page);
}

test("المالك يضيف فرعاً ويعدّله ويوقفه، والاسم المكرر مرفوض", async ({ page }) => {
  await owner(page);
  const name = unique("فرع");
  await add(page, "branches", { "اسم الفرع": name });
  await expect(row(page, name)).toBeVisible();

  await add(page, "branches", { "اسم الفرع": name });
  await expect(page.getByText("الاسم مستخدم من قبل")).toBeVisible();
  await expect(page.getByLabel("اسم الفرع")).toHaveValue(name); // ما ينمسح المكتوب

  await page.goto("/manage/branches");
  await row(page, name).click();
  await page.getByLabel("اسم الفرع").fill(`${name} معدل`);
  await page.getByLabel("مفعّل").uncheck();
  await save(page);
  await expect(row(page, `${name} معدل`)).toContainText("موقوف");
  // الموقوف ما ينعرض لحلاق جديد
  await page.goto("/manage/barbers/new");
  await expect(page.getByLabel("الفرع", { exact: true })).not.toContainText(name);
});

test("خدمة بسعر أساسي وسعر مختلف لفرع، ثم الرجوع للأساسي", async ({ page }) => {
  await owner(page);
  const name = unique("قص");
  await add(page, "services", { "اسم الخدمة": name, "السعر الأساسي بالريال": "٤٠", "فرعهم": "55.5" });
  await expect(row(page, name)).toContainText("40 ر.س");
  await expect(row(page, name)).toContainText("فرعهم: 55.50 ر.س");

  await row(page, name).click();
  await expect(page.getByLabel("فرعهم")).toHaveValue("55.5");
  await page.getByLabel("فرعهم").fill("60");
  await save(page);
  await expect(row(page, name)).toContainText("فرعهم: 60 ر.س");

  await row(page, name).click();
  await page.getByLabel("السعر الأساسي بالريال").fill("45");
  await page.getByLabel("فرعهم").fill("");
  await save(page);
  await expect(row(page, name)).toContainText("45 ر.س");
  await expect(row(page, name)).not.toContainText("فرعهم");

  await row(page, name).click();
  for (const wrong of ["", "0", "abc", "-5"]) {
    await page.getByLabel("السعر الأساسي بالريال").fill(wrong);
    await save(page);
    await expect(page.getByText("اكتب السعر الأساسي بشكل صحيح")).toBeVisible();
  }
});

test("المالك يضيف حلاقاً ويوقفه", async ({ page }) => {
  await owner(page);
  const name = unique("حلاق");
  await add(page, "barbers", { "اسم الحلاق": name });
  await expect(page.getByText("اختر الفرع", { exact: true }).last()).toBeVisible();
  await expect(page).toHaveURL("/manage/barbers/new");
  await add(page, "barbers", { "اسم الحلاق": name }, "فرعهم");
  await expect(row(page, name)).toContainText("فرعهم");
  await row(page, name).click();
  await page.getByLabel("مفعّل").uncheck();
  await save(page);
  await expect(row(page, name)).toContainText("موقوف");
});

test("كاشير جديد يدخل بحسابه، وتغيير كلمة المرور والإيقاف يشتغلون", async ({ page, browser }) => {
  await owner(page);
  const name = unique("كاشير");
  const email = `${name.split(" ")[1]}@example.com`;
  const account = { "اسم الكاشير": name, "البريد": email, "كلمة المرور": "short" };
  await add(page, "cashiers", account, "فرعهم");
  await expect(page.getByText("كلمة المرور لازم 8 أحرف أو أكثر")).toBeVisible();
  await add(page, "cashiers", { ...account, "كلمة المرور": "first-pass-1" }, "فرعهم");
  await expect(row(page, name)).toContainText("فرعهم");
  await add(page, "cashiers", { ...account, "كلمة المرور": "first-pass-1" }, "فرعهم");
  await expect(page.getByText("هذا البريد مستخدم لحساب ثاني")).toBeVisible();

  const cashier = await (await browser.newContext()).newPage();
  await login(cashier, email, "first-pass-1");
  await expect(cashier.getByText(`${name}، كاشير فرعهم`)).toBeVisible();

  await page.goto("/manage/cashiers");
  await row(page, name).click();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByLabel("كلمة مرور جديدة").fill("second-pass-2");
  await save(page);
  await expect(row(page, name)).toBeVisible();
  const again = await (await browser.newContext()).newPage();
  await login(again, email, "first-pass-1");
  await expect(again.getByText("البريد أو كلمة المرور غير صحيحة")).toBeVisible();
  await login(again, email, "second-pass-2");
  await signedIn(again);

  await row(page, name).click();
  await page.getByLabel("مفعّل").uncheck();
  await save(page);
  await expect(row(page, name)).toContainText("موقوف");
  await again.reload();
  await expect(again.getByRole("heading", { name: "حسابك غير مفعّل" })).toBeVisible();
});

test("الكاشير ما يفتح شاشات الإدارة", async ({ page }) => {
  await login(page, "cashier1");
  await signedIn(page);
  await expect(page.getByRole("heading", { name: "الإدارة" })).toHaveCount(0);
  for (const path of ["services", "services/new", "barbers", "cashiers", "cashiers/new", "branches", "branches/new"]) {
    await page.goto(`/manage/${path}`);
    await expect(page).toHaveURL("/");
  }
});

test("المالك ما يفتح سجلات منشأة ثانية، والشاشات تناسب الجوال", async ({ page, browser }) => {
  await login(page, "owner");
  await signedIn(page);
  await page.goto("/manage/cashiers");
  await expect(row(page, "سالم")).toBeVisible();
  const cashier = await row(page, "سالم").getByRole("link").getAttribute("href");
  await page.goto("/manage/branches");
  const branch = await row(page, "فرع العليا").getByRole("link").getAttribute("href");

  const other = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await owner(other);
  for (const path of [cashier!, branch!, "/manage/services/not-an-id"]) {
    await other.goto(path);
    await expect(other.getByRole("heading", { name: "الصفحة غير موجودة" })).toBeVisible();
  }
  for (const path of ["", "services", "services/new", "barbers/new", "cashiers/new", "branches"]) {
    await other.goto(path && `/manage/${path}`);
    await signedIn(other);
    expect(await fits(other), path).toBe(true);
  }
});

test("أمر إدارة مرسل من جلسة كاشير ما يغيّر شيئاً", async ({ page, browser }) => {
  // المالك يفتح النموذج، ثم نبدّل جلسته بجلسة كاشير ونرسل نفس الأمر
  const context = page.context();
  await login(page, "owner");
  await signedIn(page);
  await page.goto("/manage/branches/new");
  const name = unique("تسلل");
  await page.getByLabel("اسم الفرع").fill(name);
  const attacker = await browser.newContext();
  const other = await attacker.newPage();
  await login(other, "cashier1");
  await signedIn(other);
  await context.clearCookies();
  await context.addCookies(await attacker.cookies());
  await save(page);
  await expect(page).toHaveURL("/");
  const check = await (await browser.newContext()).newPage();
  await login(check, "owner");
  await signedIn(check);
  await check.goto("/manage/branches");
  await expect(row(check, "فرع العليا")).toBeVisible();
  await expect(row(check, name)).toHaveCount(0);
});
