import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { fits, login } from "./helpers";

const API = "http://localhost:54321";
const PASSWORD = "jaza-test-1";

/** طلب للخادم المحلي بالمفتاح السري المحلي، لتجهيز بيانات شهر سابق ما تقدر الشاشات تسجّلها. */
async function api(path: string, body: unknown, method = "POST") {
  const r = await fetch(API + path, {
    method,
    headers: { apikey: "sb_secret_local", "content-type": "application/json", prefer: "return=representation" },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${path}: ${r.status} ${text}`);
  return JSON.parse(text);
}

const month = (n: number) => {
  const now = new Date(Date.now() + 3 * 3600e3 - 5 * 3600e3);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + n, 1)).toISOString().slice(0, 7);
};
const LAST = month(-1);

/** صالون جديد بفرع وحلاق باع 1000 ريال في الشهر الماضي */
async function salon() {
  const email = `acc-${randomUUID().slice(0, 8)}@example.com`;
  const user = await api("/auth/v1/signup", { email, password: PASSWORD });
  const owner = user.user.id;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: owner, p_org: "صالون الحسابات", p_owner: "ناصر", p_phone: "966500000000" });
  const [branch] = await api("/rest/v1/branches", { org_id: org, name: "فرع واحد" });
  const [barber] = await api("/rest/v1/barbers", { org_id: org, branch_id: branch.id, name: "حمادة" });
  await api("/rest/v1/sales", {
    org_id: org, branch_id: branch.id, branch_name: branch.name, receipt_no: 1, barber_id: barber.id, barber_name: barber.name,
    cashier_id: owner, cashier_name: "ناصر", payment: "cash", total: 100000, business_day: `${LAST}-10`, request_id: randomUUID(),
  });
  return { email, barber: barber.id as string };
}
async function enter(page: Page, name: string) {
  await login(page, name);
  await expect(page.getByRole("button", { name: "خروج" })).toBeVisible();
}
const save = (page: Page) => page.getByRole("button", { name: "حفظ" }).click();
const region = (page: Page, name: string) => page.getByRole("region", { name });

test("شهر كامل: إيجار ومصروف وراتب ونسبة وسلفة وخصم وصرف", async ({ page }) => {
  test.setTimeout(45_000);
  const { email, barber } = await salon();
  await enter(page, email);
  await page.getByRole("link", { name: "الحسابات" }).click();
  await page.getByRole("link", { name: "الشهر السابق" }).click();
  await expect(page.getByRole("status").filter({ hasText: "الرواتب ناقصة" })).toContainText("حمادة");
  await expect(region(page, "فرع واحد")).toContainText("1,000 ر.س");

  // إيجار 1200 كل سنة = 100 في الشهر
  await page.getByRole("link", { name: "الإيجار" }).click();
  await page.getByRole("link", { name: "أضف", exact: true }).click();
  await page.getByLabel("المبلغ بالريال").fill("1200");
  await page.getByLabel("بداية المدة").selectOption(LAST);
  await save(page);
  await expect(page.getByRole("listitem")).toContainText("كل سنة");

  // مصروف 50 بتاريخ الشهر الماضي
  await page.goto("/expenses/new");
  await page.getByLabel("المبلغ بالريال").fill("abc");
  await save(page);
  await expect(page.getByText("اكتب المبلغ بشكل صحيح")).toBeVisible();
  await page.getByLabel("المبلغ بالريال").fill("٥٠");
  await page.getByLabel("النوع").selectOption("other");
  await save(page);
  await expect(page.getByText("اكتب وش هو المصروف")).toBeVisible();
  await page.getByLabel("ملاحظة").fill("لوحة");
  await page.getByLabel("التاريخ").fill(`${LAST}-12`);
  await save(page);
  await expect(page).toHaveURL(`/expenses?month=${LAST}`);
  await expect(page.getByRole("listitem")).toContainText("مصروف آخر: لوحة");

  // راتب 300 + 40% من 1000، ناقص سلفة 100 وخصم 20
  await page.getByRole("link", { name: "الرواتب" }).click();
  await page.getByRole("link", { name: "الشهر السابق" }).click();
  await expect(page.getByRole("listitem")).toContainText("ما تحدد راتبه");
  await page.getByRole("listitem").getByRole("link").click();
  await expect(page.getByText("حدد راتبه أو نسبته أولاً")).toBeVisible();
  await page.getByRole("link", { name: "الراتب والنسبة" }).click();
  await page.getByLabel("النسبة من مبيعاته").fill("140");
  await save(page);
  await expect(page.getByText("اكتب النسبة بين 0 و100")).toBeVisible();
  await page.getByLabel("الراتب الشهري").fill("300");
  await page.getByLabel("النسبة من مبيعاته").fill("40");
  await save(page);
  const due = region(page, "المستحق");
  await expect(due).toContainText("700 ر.س");
  for (const [kind, amount, note] of [["advance", "100", ""], ["deduction", "20", "تأخير"]]) {
    await page.getByRole("link", { name: "سلفة أو خصم" }).click();
    await page.getByLabel("النوع").selectOption(kind);
    await page.getByLabel("المبلغ بالريال").fill(amount);
    if (kind === "deduction") {
      await save(page);
      await expect(page.getByText("اكتب سبب الخصم")).toBeVisible();
    }
    await page.getByLabel("السبب أو ملاحظة").fill(note);
    await save(page);
    await expect(due).toBeVisible();
  }
  await expect(due).toContainText("580 ر.س");
  expect(await fits(page)).toBe(true);

  // إلغاء السلفة يرجعها
  const advance = page.getByRole("listitem").filter({ hasText: "سلفة" });
  await advance.getByRole("button", { name: "إلغاء" }).click();
  await advance.getByRole("button", { name: "أكد الإلغاء" }).click();
  await expect(advance.getByText("اكتب السبب")).toBeVisible();
  await advance.getByLabel("السبب").fill("سجلتها غلط");
  await advance.getByRole("button", { name: "أكد الإلغاء" }).click();
  await expect(advance).toContainText("ملغي: سجلتها غلط (ناصر)");
  await expect(due).toContainText("680 ر.س");

  // الصرف يقفل الشهر، وتغيير الراتب بعده ما يغيّره
  await page.getByRole("button", { name: "سجّل صرف الراتب" }).click();
  await expect(page.getByText("مبلغ 680 ر.س")).toBeVisible();
  await page.getByRole("button", { name: "نعم، سلّمته" }).click();
  await expect(due).toContainText("انصرف الراتب");
  await expect(page.getByRole("link", { name: "سلفة أو خصم" })).toHaveCount(0);
  await page.goto(`/accounts/wages/${barber}/terms?month=${LAST}`);
  await page.getByLabel("الراتب الشهري").fill("9000");
  await save(page);
  await expect(due).toContainText("680 ر.س");

  // 1000 - (300 + 400 - 20) - 100 - 50
  await page.goto(`/accounts?month=${LAST}`);
  await expect(region(page, "فرع واحد").getByRole("definition")).toHaveText([/1,000/, /−680/, /−100/, /−50/, /^170 ر.س/]);
  await expect(page.getByText("الرواتب ناقصة")).toHaveCount(0);
  expect(await fits(page)).toBe(true);

  // التراجع عن الصرف
  await page.goto(`/accounts/wages/${barber}?month=${LAST}`);
  await page.getByRole("button", { name: "تراجع عن الصرف" }).click();
  await page.getByLabel("السبب").fill("ما سلمته");
  await page.getByRole("button", { name: "أكد التراجع" }).click();
  await expect(due).toContainText("9,380 ر.س");

  // الشهر الحالي ما ينصرف قبل نهايته
  await page.goto(`/accounts/wages/${barber}`);
  await expect(page.getByText("الصرف يتسجّل بعد نهاية الشهر")).toBeVisible();
  await expect(page.getByRole("button", { name: "سجّل صرف الراتب" })).toHaveCount(0);

  // الإيجار المسجّل بالغلط يختفي من الحساب
  await page.goto("/accounts/fixed");
  await page.getByRole("listitem").getByRole("link").click();
  await page.getByLabel("آخر شهر ينحسب").selectOption({ label: "سجّلته بالغلط، لا تحسبه أبداً" });
  await save(page);
  await expect(page.getByRole("listitem")).toHaveCount(0);
});

test("الكاشير يسجّل مصروف فرعه ويلغيه، وما يوصل للرواتب والصافي", async ({ page, browser }) => {
  await enter(page, "cashier1");
  await expect(page.getByRole("link", { name: "الحسابات" })).toHaveCount(0);
  await page.getByRole("link", { name: "المصاريف" }).click();
  await page.getByRole("link", { name: "أضف مصروفاً" }).click();
  await expect(page.getByLabel("التاريخ")).toHaveCount(0);
  const note = `شفرات ${randomUUID().slice(0, 6)}`;
  await page.getByLabel("المبلغ بالريال").fill("12.5");
  await page.getByLabel("ملاحظة").fill(note);
  await save(page);
  const item = (p: Page) => p.getByRole("listitem").filter({ hasText: note });
  await expect(item(page)).toContainText("12.50 ر.س");
  expect(await fits(page)).toBe(true);

  const other = await (await browser.newContext()).newPage();
  await enter(other, "cashier2");
  await other.goto("/expenses");
  await expect(other.getByRole("heading", { name: "المصاريف" })).toBeVisible();
  await expect(item(other)).toHaveCount(0);

  await item(page).getByRole("button", { name: "إلغاء" }).click();
  await item(page).getByLabel("السبب").fill("مكرر");
  await item(page).getByRole("button", { name: "أكد الإلغاء" }).click();
  await expect(item(page)).toContainText("ملغي: مكرر (سالم)");

  for (const path of ["", "/wages", "/fixed", "/fixed/new", "/wages/00000000-0000-4000-8000-000000000001", "/wages/00000000-0000-4000-8000-000000000001/terms"]) {
    await page.goto(`/accounts${path}`);
    await expect(page).toHaveURL("/sell");
  }
});

test("عامل ما يحلق: له راتب وما يظهر في البيع", async ({ page }) => {
  const { email } = await salon();
  await enter(page, email);
  await page.goto("/manage/services/new");
  await page.getByLabel("اسم الخدمة").fill("قص");
  await page.getByLabel("السعر الأساسي بالريال").fill("40");
  await save(page);
  await expect(page.getByRole("listitem")).toContainText("قص");
  await page.goto("/manage/barbers/new");
  await page.getByLabel("اسم العامل").fill("عامل النظافة");
  await page.getByLabel("الفرع", { exact: true }).selectOption({ label: "فرع واحد" });
  await page.getByLabel("يظهر في شاشة البيع").uncheck();
  await save(page);
  await expect(page.getByRole("listitem").filter({ hasText: "عامل النظافة" })).toContainText("ما يظهر في البيع");
  await page.goto("/sell");
  await expect(page.getByText("حمادة")).toBeVisible();
  await expect(page.getByText("عامل النظافة")).toHaveCount(0);
  await page.goto("/accounts/wages");
  await expect(page.getByRole("listitem").filter({ hasText: "عامل النظافة" })).toBeVisible();
});
