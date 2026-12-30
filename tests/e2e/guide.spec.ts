import { expect, test } from "@playwright/test";
import { api, fits, login, signedIn } from "./helpers";

test("الدليل: المالك يبحث بلهجته ويفتح الشرح ويرجع، والكاشير يشوف اللي يخصه فقط", async ({ page, browser }) => {
  test.setTimeout(40_000);
  await login(page, "owner");
  await signedIn(page);
  await page.goto("/support");
  expect(await fits(page)).toBe(true);
  await page.getByLabel("ابحث في الدليل").fill("الموظف نسى الباسورد");
  await page.getByRole("button", { name: "بحث" }).click();
  await page.getByRole("list", { name: "نتائج البحث" }).getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "الموظف نسي كلمة المرور" })).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.getByRole("link", { name: "افتح الفريق" }).click();
  await expect(page.getByRole("heading", { name: "الفريق" })).toBeVisible();
  await page.goto("/support/guide");
  const search = page.getByRole("searchbox", { name: "ابحث في الدليل" });
  await search.fill("ايجار المحل");
  await page.getByRole("link", { name: "كيف أسجّل الإيجار؟" }).click();
  await page.getByRole("heading", { name: "كيف أسجّل الإيجار؟" }).waitFor();
  await page.goBack();
  await expect(search).toHaveValue("ايجار المحل");
  await search.fill("طيارة");
  await expect(page.getByRole("status").filter({ hasText: "ما لقينا شرحاً" })).toBeVisible();

  const cashier = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await login(cashier, "cashier1");
  await signedIn(cashier);
  await cashier.goto("/support/guide");
  await expect(cashier.getByRole("link", { name: "كيف أسجّل عملية بيع؟" })).toBeVisible();
  await expect(cashier.getByRole("link", { name: /راتب/ })).toHaveCount(0);
  await cashier.goto("/support/guide/wages");
  await expect(cashier.getByRole("heading", { name: "الصفحة غير موجودة" })).toBeVisible();
  // أثناء كتابة التذكرة
  await cashier.goto("/support/new");
  await cashier.getByLabel("اشرح لنا").fill("ابغى ألغي عملية سجلتها بالغلط");
  await expect(cashier.getByRole("region", { name: "شروحات قريبة" }).getByRole("link", { name: /كيف ألغيها/ })).toBeVisible();
  expect(await fits(cashier)).toBe(true);
});

test("سجل الأخطاء: خطأ الصفحة وخطأ الخادم يظهران للدعم جنب التذكرة، بدون بيانات العميل", async ({ page, browser }, info) => {
  test.setTimeout(45_000);
  const email = `err-${info.project.name}-${Date.now()}@example.com`;
  const { id: user } = await api("/auth/v1/admin/users", { email, password: "jaza-test-1", email_confirm: true });
  const [org] = await api("/rest/v1/organizations", { name: `محل ${info.project.name} ${Date.now()}` });
  await api("/rest/v1/profiles", { user_id: user, org_id: org.id, role: "owner", name: "سعاد" });
  await login(page, email);
  await signedIn(page);

  await page.goto("/manage/loyalty?q=0501234567");
  const reported = page.waitForResponse("**/client-error");
  await page.evaluate(() => {
    const boom = () => setTimeout(() => { throw new TypeError("x is undefined 0501234567"); });
    boom();
    boom();
  });
  expect((await reported).status()).toBe(204);
  await page.goto("/support/new");
  await page.getByLabel("اشرح لنا").fill("صفحة العملاء تعلّق عندي");
  await page.getByRole("button", { name: "إرسال" }).click();
  await page.waitForURL(/support\/[0-9a-f-]{36}$/);
  const ticket = page.url().split("/").pop();

  const hq = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await login(hq, "owner");
  await signedIn(hq);
  await hq.goto(`/hq/issues/${ticket}`);
  const log = hq.getByRole("region", { name: "أخطاء النظام عند المنشأة" });
  await expect(log.getByRole("listitem")).toHaveCount(1);
  await expect(log).toContainText("قريب من وقت التذكرة");
  await expect(log).toContainText("العملاء والولاء، سعاد");
  await log.getByText("التفاصيل للمطوّر").click();
  await expect(log).toContainText("TypeError: x is undefined *");
  await expect(log).not.toContainText("0501234567");
  expect(await fits(hq)).toBe(true);
  expect((await hq.request.post("/client-error", { data: "x", headers: { cookie: "" } })).status()).not.toBe(500);
});
