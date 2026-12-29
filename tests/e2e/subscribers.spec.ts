import { expect, test, type Page } from "@playwright/test";
import { fits, go, login, signedIn } from "./helpers";

const enter = async (page: Page, name: string, password?: string) => {
  await login(page, name, password);
  await signedIn(page);
};
const save = (page: Page) => page.getByRole("button", { name: "حفظ" }).click();

test("صالون جديد بتجربة 14 يوماً، ثم الإيقاف والتمديد", async ({ page, browser }) => {
  test.setTimeout(40_000);
  const id = Math.random().toString(36).slice(2, 8);
  const [name, email] = [`صالون ${id}`, `${id}@example.com`];
  await enter(page, "owner");
  expect(await fits(page)).toBe(true);
  await go(page, "إدارة جازة HQ");
  await page.getByRole("link", { name: "المشتركون" }).click();
  await page.getByRole("link", { name: "أضف مشتركاً" }).click();
  await page.getByLabel("اسم المنشأة").fill(name);
  await page.getByLabel("اسم المالك").fill("سعد");
  await page.getByLabel("بريد المالك").fill("owner@example.com");
  await page.getByLabel("كلمة المرور").fill("first-pass-1");
  await expect(page.getByLabel("مدة التجربة بالأيام")).toHaveValue("14");
  await save(page);
  await expect(page.getByText("هذا البريد مستخدم لحساب ثاني")).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.getByLabel("بريد المالك").fill(email);
  await save(page);
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row).toContainText("تجربة حتى");
  await expect(page.getByText("صالون التجربة", { exact: true })).toHaveCount(0); // صالون المدير نفسه
  expect(await fits(page)).toBe(true);

  const theirs = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await enter(theirs, email, "first-pass-1");
  await expect(theirs.getByText("تجربة مجانية، آخر يوم:")).toBeVisible();
  await theirs.goto("/manage/services");
  await go(theirs, "الإعدادات", "الفروع"); // القسم مفتوح بعدها في القائمة
  await theirs.getByRole("button", { name: "القائمة", exact: true }).click();
  await expect(theirs.getByRole("link", { name: "النشاط والخصم" })).toBeVisible();
  await expect(theirs.getByRole("link", { name: "إدارة جازة HQ" })).toHaveCount(0);
  await theirs.goto("/hq/subscribers");
  await expect(theirs).toHaveURL("/sell");
  await theirs.goto("/manage/barbers/new");
  await expect(theirs.getByRole("link", { name: "أضف فرعاً أولاً" })).toBeVisible();
  await theirs.goto("/sell");
  await theirs.getByRole("link", { name: "أضف فرعاً" }).click();
  await theirs.getByLabel("اسم الفرع").fill("الرئيسي");
  await save(theirs);
  await expect(theirs.getByRole("listitem").filter({ hasText: "الرئيسي" })).toBeVisible();
  await theirs.goto("/manage/services/new");
  await theirs.getByLabel("اسم المنتج أو الخدمة").fill("قص");
  await theirs.getByLabel("السعر الأساسي بالريال").fill("30");
  await save(theirs);
  await theirs.goto("/manage/barbers/new");
  await theirs.getByLabel("اسم العامل").fill("نواف");
  await theirs.getByLabel("الفرع", { exact: true }).selectOption({ label: "الرئيسي" });
  await save(theirs);
  await expect(theirs.getByText("نواف")).toBeVisible();
  await theirs.goto("/sell");
  await theirs.getByRole("button", { name: /^قص/ }).click();
  await theirs.getByText("كاش", { exact: true }).click();

  // المدير يوقفه والشاشة مفتوحة عنده
  await row.click();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByLabel("مفعّل").uncheck();
  await save(page);
  await expect(row).toContainText("موقوف");
  await theirs.getByRole("button", { name: "إتمام البيع" }).click();
  await expect(theirs.getByText("البيع متوقف").first()).toBeVisible();
  await theirs.goto("/sell");
  await expect(theirs.getByText("ما تقدر تسجّل عمليات جديدة حالياً.")).toBeVisible();
  await theirs.goto("/report");
  await expect(theirs.getByRole("heading", { name: "التقرير اليومي" })).toBeVisible();

  await row.click();
  await page.getByLabel("مفعّل").check();
  await page.getByLabel("آخر يوم في التجربة").fill("2026-01-01");
  await save(page);
  await expect(row).toContainText("انتهت التجربة");
  await theirs.goto("/sell");
  await expect(theirs.getByText("ما تقدر تسجّل عمليات جديدة حالياً.")).toBeVisible();

  await row.click();
  await page.getByLabel("آخر يوم في التجربة").fill("");
  await save(page);
  await expect(row).toContainText("بدون مدة");
  await theirs.goto("/sell");
  await theirs.getByRole("button", { name: /^قص/ }).click();
  await theirs.getByText("كاش", { exact: true }).click();
  await theirs.getByRole("button", { name: "إتمام البيع" }).click();
  await expect(theirs.getByText("تم تسجيل العملية")).toBeVisible();
});

test("شاشة المشتركين مخفية عن الكاشير وعن مالك صالون ثاني", async ({ page, browser }) => {
  for (const name of ["cashier1", "other"]) {
    const p = name === "other" ? page : await (await browser.newContext()).newPage();
    await enter(p, name);
    await expect(p.getByRole("link", { name: "إدارة جازة HQ" })).toHaveCount(0);
    for (const path of ["", "/subscribers", "/subscribers/new", "/issues", "/team", "/log", "/marketers", "/subscribers/00000000-0000-4000-8000-000000000001"]) {
      await p.goto(`/hq${path}`);
      await expect(p).toHaveURL("/sell");
    }
  }
});
