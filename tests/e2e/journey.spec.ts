import { expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

/** يوم كامل من الصفر على فرع جديد، فالأرقام مضبوطة وما تتأثر ببقية الاختبارات. */
test("من إضافة الفرع إلى تقرير آخر اليوم", async ({ page, browser }) => {
  test.setTimeout(40_000);
  const id = Math.random().toString(36).slice(2, 8);
  const [branch, barber1, barber2, service, cashier] = ["فرع", "حلاق أ", "حلاق ب", "خدمة", "كاشير"].map((n) => `${n} ${id}`);

  await login(page, "other");
  await expect(page.getByRole("button", { name: "خروج" })).toBeVisible();
  const add = async (section: string, fields: Record<string, string>, inBranch = false) => {
    await page.goto(`/manage/${section}/new`);
    for (const [label, value] of Object.entries(fields)) await page.getByLabel(label, { exact: true }).fill(value);
    if (inBranch) await page.getByLabel("الفرع", { exact: true }).selectOption({ label: branch });
    await page.getByRole("button", { name: "حفظ" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: Object.values(fields)[0] })).toBeVisible();
  };
  await add("branches", { "اسم الفرع": branch });
  await add("services", { "اسم الخدمة": service, "السعر الأساسي بالريال": "30", [branch]: "35.5" });
  await add("barbers", { "اسم العامل": barber1 }, true);
  await add("barbers", { "اسم العامل": barber2 }, true);
  await add("cashiers", { "اسم الكاشير": cashier, "البريد": `${id}@example.com`, "كلمة المرور": "first-pass-1" }, true);

  const till = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await login(till, `${id}@example.com`, "first-pass-1");
  const sell = async (p: Page, qty: number, barber: string, payment: string, no: number) => {
    await p.getByRole("link", { name: "البيع" }).click();
    for (let i = 0; i < qty; i++) await p.getByRole("button", { name: new RegExp(`^${service}`) }).click();
    await p.getByText(barber, { exact: true }).click();
    await p.getByText(payment, { exact: true }).click();
    await p.getByRole("button", { name: "إتمام البيع" }).click();
    await expect(p.getByText("تم تسجيل العملية")).toBeVisible();
    await expect(p.getByRole("article")).toContainText(`إيصال رقم ${no}`);
  };
  await sell(till, 1, barber1, "كاش", 1);
  await sell(till, 2, barber2, "شبكة", 2);
  await sell(till, 3, barber1, "تحويل", 3);
  await till.getByRole("button", { name: "إلغاء العملية" }).click();
  await till.getByLabel("سبب الإلغاء").fill("العميل ألغى");
  await till.getByRole("button", { name: "تأكيد الإلغاء" }).click();
  await expect(till.getByRole("article")).toContainText("عملية ملغاة");
  await sell(till, 1, barber1, "كاش", 4); // الرقم الملغى ما يُعاد استخدامه

  await page.goto("/report");
  const report = page.getByRole("region", { name: branch });
  await expect(report).toContainText("142 ر.س"); // 35.5 + 71 + 35.5
  await expect(report).toContainText("عدد العمليات: 3");
  await expect(report.getByRole("definition")).toHaveText(["71 ر.س", "71 ر.س", "0 ر.س"]);
  await expect(report.getByRole("row").filter({ hasText: barber1 })).toContainText("71 ر.س");
  await expect(report.getByRole("row").filter({ hasText: barber2 })).toContainText("71 ر.س");
  await expect(report).toContainText("ملغاة: 1، بقيمة 106.50 ر.س");
});
