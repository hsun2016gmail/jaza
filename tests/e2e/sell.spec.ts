import { expect, test, type Page } from "@playwright/test";
import { fits, login } from "./helpers";

const service = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name}`) });
const choose = (page: Page, name: string) => page.getByText(name, { exact: true }).click();
const total = (page: Page) => page.getByLabel("الإجمالي", { exact: true });
const finish = (page: Page) => page.getByRole("button", { name: "إتمام البيع" }).click();
const done = (page: Page) => expect(page.getByText("تم تسجيل العملية")).toBeVisible();

async function cashier(page: Page, name = "cashier1") {
  await login(page, name);
  await expect(page.getByRole("heading", { name: /عملية جديدة/ })).toBeVisible();
}

test("بيع كامل من الكاشير ثم الإيصال", async ({ page }) => {
  await cashier(page);
  expect(await fits(page)).toBe(true);
  await service(page, "قص شعر").click();
  await service(page, "ذقن").click();
  await service(page, "ذقن").click();
  await expect(total(page)).toHaveText("90 ر.س");
  await page.getByRole("button", { name: "أنقص ذقن" }).click();
  await expect(total(page)).toHaveText("65 ر.س");
  await expect(page.getByText("رامي")).toHaveCount(0); // حلاق الفرع الثاني
  await choose(page, "خالد");
  await choose(page, "تحويل");
  await finish(page);
  await done(page);

  const receipt = page.getByRole("article");
  for (const t of ["صالون التجربة", "فرع العليا", "قص شعر × 1", "ذقن × 1", "65 ر.س", "تحويل", "خالد", "سالم", "هذا إيصال وليس فاتورة ضريبية"])
    await expect(receipt).toContainText(t);
  await expect(receipt).not.toContainText(/زاتكا|zatca|ضريبة القيمة/i);
  expect(await fits(page)).toBe(true);
  const link = await page.getByRole("link", { name: "إرسال بالواتساب" }).getAttribute("href");
  expect(decodeURIComponent(link!)).toContain("الإجمالي: 65 ر.س");

  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("link", { name: "عملية جديدة" })).toBeHidden();
  await expect(page.getByRole("button", { name: "خروج" })).toBeHidden();
  await expect(receipt).toBeVisible();
  await page.emulateMedia({ media: "screen" });

  await page.getByRole("link", { name: "عملية جديدة" }).click();
  await expect(total(page)).toHaveText("0 ر.س");
});

test("العملية الناقصة ما تنحفظ", async ({ page }) => {
  await cashier(page);
  await finish(page);
  await expect(page.getByText("اختر خدمة واحدة على الأقل")).toBeVisible();
  await service(page, "ذقن").click();
  await finish(page);
  await expect(page.getByText("اختر الحلاق")).toBeVisible();
  await choose(page, "ياسر");
  await finish(page);
  await expect(page.getByText("اختر طريقة الدفع")).toBeVisible();
  await expect(page).toHaveURL("/sell");
});

test("السعر يختلف بين الفروع، والمالك يبيع في الفرع اللي يختاره", async ({ page }) => {
  await login(page, "owner");
  await expect(page.getByText("أبو فهد، المالك")).toBeVisible();
  await page.goto("/sell");
  const branches = page.getByRole("navigation", { name: "اختر الفرع" });
  await branches.getByText("فرع العليا").click();
  await expect(page.getByRole("heading", { name: "عملية جديدة في فرع العليا" })).toBeVisible();
  await service(page, "قص شعر").click();
  await expect(total(page)).toHaveText("40 ر.س");
  await branches.getByText("فرع النرجس").click();
  await expect(page.getByRole("heading", { name: "عملية جديدة في فرع النرجس" })).toBeVisible();
  await expect(total(page)).toHaveText("0 ر.س"); // السلة ما تنتقل بين الفروع
  await service(page, "قص شعر").click();
  await expect(total(page)).toHaveText("50 ر.س");
  await choose(page, "كاش"); // الحلاق الوحيد مختار تلقائياً
  await finish(page);
  await done(page);
  await expect(page.getByRole("article")).toContainText("رامي");
  await expect(page.getByRole("article")).toContainText("فرع النرجس");
});

test("إعادة المحاولة بعد انقطاع الرد ترجع نفس العملية وما تكررها", async ({ page }, info) => {
  await cashier(page);
  // كمية مختلفة لكل مقاس، عشان نعدّ عمليات هذا الاختبار وحده
  const qty = info.project.name === "phone" ? 7 : 9;
  for (let i = 0; i < qty; i++) await service(page, "صبغة").click();
  await choose(page, "خالد");
  await choose(page, "شبكة");
  let lost = 0;
  await page.route("**/sell", async (route) => {
    if (route.request().method() !== "POST" || lost) return route.continue();
    lost++;
    await route.fetch(); // وصلت الخادم وانحفظت
    await route.abort(); // والرد ما وصل للجوال
  });
  await finish(page);
  await expect(page.getByText("وما راح تتكرر العملية")).toBeVisible();
  expect(lost).toBe(1);
  await finish(page);
  await done(page);
  await page.goto("/receipts");
  await expect(page.getByRole("listitem").filter({ hasText: `${qty * 80} ر.س` })).toHaveCount(1);
});

test("تغيّر السعر والشاشة مفتوحة: ينرفض البيع ويظهر الإجمالي الجديد", async ({ page, browser }) => {
  const name = `خدمة ${Math.random().toString(36).slice(2, 8)}`;
  const owner = await (await browser.newContext()).newPage();
  await login(owner, "owner");
  await expect(owner.getByRole("link", { name: "الإدارة" })).toBeVisible();
  const setPrice = async (price: string) => {
    await owner.getByLabel("السعر الأساسي بالريال").fill(price);
    await owner.getByRole("button", { name: "حفظ" }).click();
    await expect(owner.getByRole("listitem").filter({ hasText: name })).toContainText(`${price} ر.س`);
  };
  await owner.goto("/manage/services/new");
  await owner.getByLabel("اسم الخدمة").fill(name);
  await setPrice("10");

  await cashier(page);
  await service(page, name).click();
  await choose(page, "خالد");
  await choose(page, "كاش");
  await expect(total(page)).toHaveText("10 ر.س");

  await owner.getByRole("listitem").filter({ hasText: name }).click();
  await setPrice("15");

  await finish(page);
  await expect(page.getByText("تغيّر السعر الآن")).toBeVisible();
  await expect(total(page)).toHaveText("15 ر.س");
  await finish(page);
  await done(page);
  await expect(page.getByRole("article")).toContainText("15 ر.س");
});

test("الكاشير يشوف إيصالات فرعه فقط", async ({ page, browser }) => {
  await cashier(page);
  await service(page, "ذقن").click();
  await choose(page, "ياسر");
  await choose(page, "كاش");
  await finish(page);
  await done(page);
  const path = new URL(page.url()).pathname;
  await page.goto("/receipts");
  await expect(page.locator(`a[href="${path}"]`)).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await cashier(other, "cashier2");
  await other.goto(path);
  await expect(other.getByRole("heading", { name: "الصفحة غير موجودة" })).toBeVisible();
  await other.goto("/receipts");
  await expect(other.getByRole("heading", { name: "آخر العمليات" })).toBeVisible();
  await expect(other.locator(`a[href="${path}"]`)).toHaveCount(0);
});
