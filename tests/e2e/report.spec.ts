import { expect, test, type Page } from "@playwright/test";
import { fits, login } from "./helpers";

// الأرقام من الأيام الثابتة في tests/stack/start.mjs
const DAY = "/report?day=2026-01-15";
const part = (page: Page, name: string) => page.getByRole("region", { name });
const row = (page: Page, branch: string, barber: string) =>
  part(page, branch).getByRole("row").filter({ hasText: barber });

async function enter(page: Page, name: string) {
  await login(page, name);
  await expect(page.getByRole("button", { name: "خروج" })).toBeVisible();
}

test("المالك: كل فرع والإجمالي ومبيعات كل حلاق", async ({ page }) => {
  await enter(page, "owner");
  await page.goto(DAY);
  const all = part(page, "إجمالي الفرعين");
  await expect(all).toContainText("180.50 ر.س"); // 40 + 65 + 25.50 + 50
  await expect(all).toContainText("عدد العمليات: 4");
  await expect(all.getByRole("definition")).toHaveText(["90 ر.س", "65 ر.س", "25.50 ر.س"]);

  await expect(part(page, "فرع العليا")).toContainText("130.50 ر.س");
  await expect(part(page, "فرع العليا")).toContainText("عدد العمليات: 3");
  await expect(row(page, "فرع العليا", "خالد")).toContainText("105 ر.س");
  await expect(row(page, "فرع العليا", "ياسر")).toContainText("25.50 ر.س"); // عملية 1:30 ليلاً
  await expect(part(page, "فرع النرجس")).toContainText("عدد العمليات: 1");
  await expect(row(page, "فرع النرجس", "رامي")).toContainText("50 ر.س");

  // الملغاة خارج الإجمالي وظاهرة بسببها
  await expect(part(page, "فرع العليا")).toContainText("ملغاة: 1، بقيمة 700 ر.س");
  await expect(part(page, "فرع العليا")).toContainText("خطأ في المبلغ (سالم)");
  await expect(part(page, "فرع النرجس")).not.toContainText("ملغاة");
  expect(await fits(page)).toBe(true);
});

test("التنقل بين الأيام، والتاريخ الغلط أو القادم يرجع لليوم", async ({ page }) => {
  await enter(page, "owner");
  await page.goto(DAY);
  await page.getByRole("link", { name: "اليوم التالي" }).click();
  await expect(part(page, "فرع العليا")).toContainText("111 ر.س"); // عملية 5:30 الفجر
  await page.getByRole("link", { name: "اليوم السابق" }).click();
  await expect(part(page, "إجمالي الفرعين")).toContainText("180.50 ر.س");
  await page.getByLabel("تاريخ التقرير").fill("2026-01-10");
  await expect(page).toHaveURL("/report?day=2026-01-10");
  await expect(part(page, "إجمالي الفرعين")).toContainText("عدد العمليات: 0");
  for (const day of ["2026-02-30", "2999-01-01", "abc"]) {
    await page.goto(`/report?day=${day}`);
    await expect(page.getByText(/^اليوم، /)).toBeVisible();
    await expect(page.getByRole("link", { name: "اليوم التالي" })).toHaveCount(0);
  }
});

test("الكاشير يشوف تقرير فرعه فقط", async ({ page }) => {
  await enter(page, "cashier2");
  await page.goto(DAY);
  await expect(part(page, "فرع النرجس")).toContainText("50 ر.س");
  await expect(page.getByRole("region")).toHaveCount(1);
  await expect(page.getByText("180.50")).toHaveCount(0);
  await expect(page.getByText("خالد")).toHaveCount(0);
});

test("يوم فيه أكثر من 1000 عملية ينحسب كاملاً، ومنشأة ثانية ما تظهر", async ({ page }) => {
  await enter(page, "other");
  await page.goto("/report?day=2026-01-20");
  await expect(part(page, "فرعهم")).toContainText("12,340 ر.س");
  await expect(part(page, "فرعهم")).toContainText("عدد العمليات: 1234");
  await page.goto(DAY);
  await expect(part(page, "فرعهم")).toContainText("عدد العمليات: 0");
  await expect(page.getByText("فرع العليا")).toHaveCount(0);
});

test("البيع يظهر في تقرير اليوم، والإلغاء يشيله من الإجمالي", async ({ page }) => {
  await enter(page, "cashier2");
  // مبلغ مميز لكل عملية، لأن اختبارات ثانية تبيع في نفس الوقت: نتابع عمليتنا بالسبب المكتوب
  await page.getByRole("button", { name: /^ذقن/ }).click();
  await page.getByText("تحويل", { exact: true }).click();
  await page.getByRole("button", { name: "إتمام البيع" }).click();
  await expect(page.getByText("تم تسجيل العملية")).toBeVisible();
  const receipt = new URL(page.url()).pathname;
  await page.getByRole("link", { name: "التقرير" }).click();
  await expect(row(page, "فرع النرجس", "رامي")).toBeVisible();
  await expect(page.locator(`a[href="${receipt}"]`)).toHaveCount(0);

  const reason = `سبب ${Math.random().toString(36).slice(2, 8)}`;
  await page.goto(receipt);
  await page.getByRole("button", { name: "إلغاء العملية" }).click();
  await page.getByLabel("سبب الإلغاء").fill(reason);
  await page.getByRole("button", { name: "تأكيد الإلغاء" }).click();
  await expect(page.getByRole("article")).toContainText("عملية ملغاة");
  await page.getByRole("link", { name: "التقرير" }).click();
  await expect(part(page, "فرع النرجس")).toContainText(reason);
});
