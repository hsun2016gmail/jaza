import { expect, test, type Page } from "@playwright/test";
import { fits, login } from "./helpers";

const OLD_SALE = "/receipts/00000000-0000-4000-8000-000000000001"; // من بيانات tests/stack
const open = (page: Page) => page.getByRole("button", { name: "إلغاء العملية" });
const confirm = (page: Page) => page.getByRole("button", { name: "تأكيد الإلغاء" });

async function sell(page: Page) {
  await login(page, "cashier1");
  await page.getByRole("button", { name: /^ذقن/ }).click();
  await page.getByText("خالد", { exact: true }).click();
  await page.getByText("كاش", { exact: true }).click();
  await page.getByRole("button", { name: "إتمام البيع" }).click();
  await expect(page.getByText("تم تسجيل العملية")).toBeVisible();
  return new URL(page.url()).pathname;
}

test("الكاشير يلغي بسبب مكتوب، والعملية تبقى ظاهرة", async ({ page }) => {
  const path = await sell(page);
  await open(page).click();
  await confirm(page).click();
  await expect(page.getByText("اكتب سبب الإلغاء، من 3 إلى 300 حرف")).toBeVisible();
  await page.getByLabel("سبب الإلغاء").fill("  ");
  await confirm(page).click();
  await expect(page.getByText("اكتب سبب الإلغاء، من 3 إلى 300 حرف")).toBeVisible();
  expect(await fits(page)).toBe(true);

  await page.getByRole("button", { name: "العميل ألغى" }).click();
  await expect(page.getByLabel("سبب الإلغاء")).toHaveValue("العميل ألغى");
  await page.getByLabel("سبب الإلغاء").fill("العميل ألغى بعد الدفع");
  await confirm(page).click();

  const receipt = page.getByRole("article");
  await expect(receipt).toContainText("عملية ملغاة");
  await expect(receipt).toContainText("السبب: العميل ألغى بعد الدفع");
  await expect(receipt).toContainText("ألغاها سالم");
  await expect(receipt).toContainText("25 ر.س");
  await expect(open(page)).toHaveCount(0);
  await expect(page.getByText("تم تسجيل العملية")).toHaveCount(0);

  await page.goto("/receipts");
  const row = page.getByRole("listitem").filter({ has: page.locator(`a[href="${path}"]`) });
  await expect(row).toContainText("ملغاة");
});

test("التراجع ما يلغي شيئاً", async ({ page }) => {
  await sell(page);
  await open(page).click();
  await page.getByLabel("سبب الإلغاء").fill("تجربة");
  await page.getByRole("button", { name: "تراجع" }).click();
  await page.reload();
  await expect(page.getByRole("article")).toBeVisible();
  await expect(page.getByText("عملية ملغاة")).toHaveCount(0);
});

test("بعد نهاية اليوم المالك فقط يلغي", async ({ page, browser }) => {
  await login(page, "cashier1");
  await expect(page.getByRole("heading", { name: /عملية جديدة/ })).toBeVisible();
  await page.goto(OLD_SALE);
  await expect(page.getByText("المالك فقط يقدر يلغيها")).toBeVisible();
  await expect(open(page)).toHaveCount(0);

  const owner = await (await browser.newContext()).newPage();
  await login(owner, "owner");
  await expect(owner.getByRole("heading", { name: /عملية جديدة/ })).toBeVisible();
  await owner.goto(OLD_SALE);
  await expect(open(owner)).toBeVisible();
});

test("شخصان يلغيان نفس العملية: الأول ينحسب والثاني يشوف إلغاء الأول", async ({ page, browser }) => {
  const path = await sell(page);
  await open(page).click();
  await page.getByLabel("سبب الإلغاء").fill("سبب الكاشير");

  const owner = await (await browser.newContext()).newPage();
  await login(owner, "owner");
  await expect(owner.getByRole("heading", { name: /عملية جديدة/ })).toBeVisible();
  await owner.goto(path);
  await open(owner).click();
  await owner.getByLabel("سبب الإلغاء").fill("سبب المالك");
  await confirm(owner).click();
  await expect(owner.getByRole("article")).toContainText("ألغاها أبو فهد");

  await confirm(page).click();
  await expect(page.getByRole("article")).toContainText("السبب: سبب المالك");
});

test("انقطاع النت وقت الإلغاء يعطي رسالة وما يضيع السبب", async ({ page }) => {
  await sell(page);
  await open(page).click();
  await page.getByLabel("سبب الإلغاء").fill("سبب مهم");
  await page.route("**/receipts/**", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await confirm(page).click();
  await expect(page.getByText("انقطع الاتصال. حاول مرة ثانية")).toBeVisible();
  await expect(page.getByLabel("سبب الإلغاء")).toHaveValue("سبب مهم");
  await page.unroute("**/receipts/**");
  await confirm(page).click();
  await expect(page.getByRole("article")).toContainText("السبب: سبب مهم");
});
