import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { api, fits, login, PASSWORD } from "./helpers";

test("الولاء: تفعيل، ثم أختام، ثم مكافأة تغطي المبلغ، ثم حذف بيانات العميل", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const id = randomUUID().slice(0, 8);
  const [email, till] = [`lo-${id}@example.com`, `lc-${id}@example.com`];
  const user = async (e: string) => (await api("/auth/v1/signup", { email: e, password: PASSWORD })).user.id as string;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: await user(email), p_org: `محل ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  const [branch] = await api("/rest/v1/branches", { org_id: org, name: "الفرع" });
  await api("/rest/v1/barbers", { org_id: org, branch_id: branch.id, name: "خالد" });
  await api("/rest/v1/services", { org_id: org, name: "قص", price: 4000 });
  await api("/rest/v1/profiles", { user_id: await user(till), org_id: org, role: "cashier", branch_id: branch.id, name: "زياد" });

  await login(page, email);
  await expect(page.getByText("ناصر، المالك")).toBeVisible();
  await page.goto("/manage/loyalty");
  await page.getByRole("radio", { name: /أختام/ }).check();
  await page.getByLabel("كم عملية للمكافأة؟").fill("٢");
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("اكتب قيمة المكافأة")).toBeVisible();
  await page.getByLabel("اسم المكافأة").fill("حلاقة مجانية");
  await page.getByLabel("قيمة المكافأة بالريال").fill("50");
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("انحفظ نظام الولاء")).toBeVisible();
  await expect(page.getByText("يظهر العملاء هنا بعد أول عملية")).toBeVisible();
  expect(await fits(page)).toBe(true);

  const cashier: Page = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await login(cashier, till);
  const phone = cashier.getByLabel("جوال العميل", { exact: true });
  const finish = () => cashier.getByRole("button", { name: "إتمام البيع" }).click();
  const receipt = cashier.getByRole("article");
  await cashier.getByRole("button", { name: /^قص/ }).click();
  await cashier.getByText("كاش", { exact: true }).click();
  await phone.fill("05012");
  await finish();
  await expect(cashier.getByText("رقم العميل غير صحيح")).toBeVisible();
  await phone.fill("0501234567");
  await cashier.getByLabel("اسم العميل (اختياري)").fill("فهد");
  await finish();
  await expect(receipt).toContainText("بطاقة الولاء: 1 من 2");
  await expect(cashier.getByLabel("جوال العميل (اختياري)")).toHaveValue("+966501234567");
  expect(decodeURIComponent((await cashier.getByRole("link", { name: "إرسال بالواتساب" }).getAttribute("href"))!)).toMatch(/wa\.me\/966501234567[^]*بطاقة الولاء: 1 من 2/);

  // العميل يفتح بطاقته من الواتساب بدون دخول، والكاشير يصوّرها ويبيع له
  const sent = decodeURIComponent((await cashier.getByRole("link", { name: "إرسال بالواتساب" }).getAttribute("href"))!);
  const card = /http\S+\/c\/[0-9a-f-]{36}/.exec(sent)![0].replace(/^https?:\/\/[^/]+/, "");
  const guest = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await guest.goto(card);
  await expect(guest.getByRole("article")).toContainText("1 من 2");
  await expect(guest.getByRole("article")).toContainText("حلاقة مجانية");
  await expect(guest.getByRole("img", { name: "رمز بطاقتك" })).toBeVisible();
  await expect(guest.getByText("966501234567")).toHaveCount(0);
  await expect(guest.getByRole("link", { name: "سجّل عملية لهذا العميل" })).toHaveCount(0);
  expect(await fits(guest)).toBe(true);
  expect((await guest.goto(`/c/${randomUUID()}`))!.status()).toBe(404);
  await cashier.goto(card);
  await cashier.getByRole("link", { name: "سجّل عملية لهذا العميل" }).click();
  await expect(phone).toHaveValue("+966501234567");
  await expect(cashier.getByText("1 من 2")).toBeVisible();

  await cashier.goto("/sell");
  await cashier.getByRole("button", { name: /^قص/ }).click();
  await phone.fill("٠٥٠١٢٣٤٥٦٧");
  await expect(cashier.getByText("1 من 2")).toBeVisible();
  await expect(cashier.getByRole("button", { name: /استخدم المكافأة/ })).toHaveCount(0);
  await cashier.getByText("شبكة", { exact: true }).click();
  await finish();
  await expect(receipt).toContainText("مبروك! لك حلاقة مجانية");

  await cashier.getByRole("link", { name: "عملية جديدة" }).click();
  await cashier.getByRole("button", { name: /^قص/ }).click();
  await phone.fill("0501234567");
  await cashier.getByRole("button", { name: "استخدم المكافأة: حلاقة مجانية، خصم حتى 50 ر.س" }).click();
  await expect(cashier.getByLabel("الإجمالي", { exact: true })).toHaveText("0 ر.س");
  await expect(cashier.getByRole("group", { name: "طريقة الدفع" })).toHaveCount(0);
  expect(await fits(cashier)).toBe(true);
  await finish();
  for (const t of ["قبل الخصم40 ر.س", "مكافأة الولاء40 ر.س", "الإجمالي0 ر.س", "بطاقة الولاء: 0 من 2"]) await expect(receipt).toContainText(t);
  await cashier.goto("/manage/loyalty");
  await expect(cashier).toHaveURL("/sell");

  await page.goto("/manage/loyalty");
  await page.getByLabel("ابحث بالاسم أو الجوال").fill("0501234567");
  await page.getByRole("button", { name: "بحث" }).click();
  await expect(page).toHaveURL(/q=/);
  const row = page.getByRole("listitem");
  await expect(row).toContainText("فهد");
  await expect(row).toContainText("80 ر.س3 عملية");
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "احذف بيانات فهد" }).click();
  await page.getByRole("button", { name: "احذف نهائياً" }).click();
  await expect(page.getByText("ما لقينا عميلاً بهذا البحث")).toBeVisible();
});
