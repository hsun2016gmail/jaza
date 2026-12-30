import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, go, login, PASSWORD, signedIn } from "./helpers";

test("البيجر: من البيع إلى جوال العميل، والموظف يعرف إذا ينادي بصوته", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const id = randomUUID().slice(0, 8);
  const email = `pg-${id}@example.com`;
  const user = (await api("/auth/v1/signup", { email, password: PASSWORD })).user.id as string;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: user, p_org: `كوفي ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  await api(`/rest/v1/organizations?id=eq.${org}`, { activity: "cafe", sell_without_worker: true, prep_on: true }, "PATCH");
  await api("/rest/v1/branches", { org_id: org, name: "الشمال" });
  await api("/rest/v1/services", { org_id: org, name: "لاتيه", price: 1500 });
  await login(page, email);
  await signedIn(page);
  await go(page, "شاشة التحضير");
  await page.getByRole("link", { name: "بيجر العملاء: متوقف" }).click();
  await page.getByLabel("تفعيل البيجر").check();
  await page.getByLabel("رسالة الجاهزية").fill("ننتظرك عند الشباك");
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByRole("link", { name: "بيجر العملاء: شغال" })).toBeVisible();

  const sell = async () => {
    await page.goto("/sell");
    await page.getByRole("button", { name: /لاتيه/ }).first().click();
    await page.getByText("كاش", { exact: true }).click();
    await page.getByRole("button", { name: "إتمام البيع" }).click();
    await expect(page.getByRole("img", { name: "رمز متابعة الطلب" })).toBeVisible();
    return page.url().match(/receipts\/([0-9a-f-]{36})/)![1];
  };
  const first = await sell();
  expect(await fits(page)).toBe(true);

  // العميل يوصل للمتابعة من باركود الإيصال، بدون دخول
  const customer = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await customer.goto(`/r/${first}`);
  await customer.getByRole("link", { name: "تابع طلبك" }).click();
  await expect(customer).toHaveURL(/\/t\/[0-9a-f]{40}$/);
  await expect(customer.getByRole("heading", { name: "جاري التحضير" })).toBeVisible();
  await expect(customer.getByText("طلبك هو التالي")).toBeVisible();
  // نسجّل أوامر الاهتزاز بدل جهاز حقيقي
  await customer.evaluate(() => {
    const w = window as unknown as { buzz: unknown[] };
    w.buzz = [];
    Object.defineProperty(navigator, "vibrate", { configurable: true, value: (p: unknown) => w.buzz.push(p) });
  });
  const buzz = () => customer.evaluate(() => (window as unknown as { buzz: unknown[] }).buzz);
  await customer.getByRole("button", { name: "نبّهني لما يجهز" }).click();
  expect(await buzz()).toEqual([300]);
  await expect(customer.getByText("خلّ هذه الصفحة مفتوحة")).toBeVisible(); // رفض الإذن
  expect(await fits(customer)).toBe(true);

  await go(page, "شاشة التحضير");
  await page.getByRole("button", { name: "طلب 1 جاهز" }).click();
  await expect(page.getByText("طلب 1: العميل ما فعّل الإشعارات. نادِ رقمه.")).toBeVisible();
  await expect(customer.getByRole("heading", { name: "طلبك جاهز" })).toBeVisible({ timeout: 12_000 });
  await expect(customer.getByText("ننتظرك عند الشباك")).toBeVisible();
  await expect.poll(async () => (await buzz()).length, { timeout: 8_000 }).toBeGreaterThan(3); // يكرر لين يوقفه
  expect(await fits(customer)).toBe(true);
  await customer.getByRole("button", { name: "وصلت، أوقف التنبيه" }).click();
  await expect(customer.getByRole("button", { name: "وصلت، أوقف التنبيه" })).toHaveCount(0);
  const stopped = await buzz();
  expect(stopped.at(-1)).toBe(0);
  await customer.waitForTimeout(2_500);
  expect(await buzz()).toEqual(stopped);

  // انقطاع نت العميل يظهر ويرجع لحاله
  const second = await sell();
  await customer.goto(`/r/${second}`);
  await customer.getByRole("link", { name: "تابع طلبك" }).click();
  await expect(customer.getByRole("heading", { name: "جاري التحضير" })).toBeVisible();
  await customer.route("**/rest/v1/rpc/public_pager", (r) => r.abort());
  await expect(customer.getByText("انقطع الاتصال")).toBeVisible({ timeout: 12_000 });
  await customer.unroute("**/rest/v1/rpc/public_pager");
  await page.goto(`/receipts/${second}`);
  await page.getByRole("button", { name: "الطلب جاهز، نبّه العميل" }).click();
  await expect(page.getByText("الطلب جاهز", { exact: true })).toBeVisible();
  await expect(customer.getByRole("heading", { name: "طلبك جاهز" })).toBeVisible({ timeout: 12_000 });

  // منشأة ثانية ما تغيّر الطلب، والرابط الغلط ما يفتح شيئاً
  const stranger = await (await browser.newContext()).newPage();
  await login(stranger, "other");
  await signedIn(stranger);
  expect((await stranger.request.post("/prep/ready", { data: second })).status()).toBe(403);
  expect((await customer.goto(`/t/${"a".repeat(40)}`))!.status()).toBe(200);
  await expect(customer.getByText("انتهى رابط هذا الطلب")).toBeVisible();
  expect((await customer.goto("/t/abc"))!.status()).toBe(404);
});
