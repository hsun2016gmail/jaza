import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, go, login, PASSWORD, signedIn } from "./helpers";

test("التحضير: الطلب يوصل للباريستا لحاله، ويجهّزه ويرجّعه، والملغى ينبّه عنه", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const id = randomUUID().slice(0, 8);
  const [email, staff] = [`pr-${id}@example.com`, `pb-${id}@example.com`];
  const user = async (e: string) => (await api("/auth/v1/signup", { email: e, password: PASSWORD })).user.id as string;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: await user(email), p_org: `كوفي ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  await api(`/rest/v1/organizations?id=eq.${org}`, { activity: "cafe", sell_without_worker: true }, "PATCH");
  await api("/rest/v1/branches", { org_id: org, name: "الشمال" });
  await api("/rest/v1/services", { org_id: org, name: "لاتيه", price: 1500, extras: [{ name: "حليب شوفان", price: 200 }] });

  await login(page, email);
  await signedIn(page);
  await go(page, "شاشة التحضير");
  await page.getByRole("button", { name: "شغّل شاشة التحضير" }).click();
  await expect(page.getByRole("heading", { name: "تحضير الشمال (0)" })).toBeVisible();
  await page.goto("/manage/cashiers/new");
  await page.getByLabel("اسم الموظف").fill("سعد");
  await page.getByLabel("الفرع").selectOption({ label: "الشمال" });
  await page.getByLabel("البريد").fill(staff);
  await page.getByLabel("كلمة المرور").fill(PASSWORD);
  await page.getByRole("button", { name: "باريستا" }).click();
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "سعد" })).toContainText("باريستا، الشمال");

  const b = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await login(b, staff);
  await expect(b).toHaveURL("/prep");
  await expect(b.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link")).toHaveText(["التحضير"]);
  await expect(b.getByText("ما فيه طلبات تنتظر")).toBeVisible();
  await b.goto("/sell");
  await expect(b).toHaveURL("/prep");
  await b.getByRole("button", { name: "شغّل صوت التنبيه" }).click();
  await expect(b.getByRole("button", { name: "صوت التنبيه شغال" })).toHaveAttribute("aria-pressed", "true");

  const sell = async () => {
    await page.goto("/sell");
    await page.getByRole("button", { name: /لاتيه/ }).first().click();
    await page.getByText("حليب شوفان").click();
    await page.getByRole("button", { name: /أضف للطلب/ }).click();
    await page.getByText("كاش", { exact: true }).click();
    await page.getByRole("button", { name: "إتمام البيع" }).click();
    await expect(page.getByText("تم تسجيل العملية")).toBeVisible();
  };
  const waiting = b.getByRole("list", { name: "الطلبات المنتظرة" });
  await sell();
  await expect(waiting.getByRole("heading", { name: "طلب 1" })).toBeVisible({ timeout: 12_000 }); // بدون تحديث الصفحة
  await expect(waiting).toContainText("1×لاتيهحليب شوفان");
  await expect(b.locator("main")).not.toContainText("ر.س");
  expect(await fits(b)).toBe(true);
  await b.getByRole("button", { name: "طلب 1 جاهز" }).click();
  await expect(b.getByText("ما فيه طلبات تنتظر")).toBeVisible();
  await b.getByRole("button", { name: "رجّع طلب 1 للتحضير" }).click();
  await expect(waiting.getByRole("heading", { name: "طلب 1" })).toBeVisible();

  await page.getByRole("button", { name: "إلغاء العملية" }).click();
  await page.getByLabel("سبب الإلغاء").fill("تجربة");
  await page.getByRole("button", { name: "تأكيد الإلغاء" }).click();
  await expect(waiting.getByText("ملغى، لا تحضّره")).toBeVisible({ timeout: 12_000 });

  // انقطاع النت يظهر، ويرجع لحاله
  await b.route("**/rest/v1/rpc/**", (r) => r.abort());
  await expect(b.getByText("انقطع الاتصال، والطلبات الجديدة")).toBeVisible({ timeout: 12_000 });
  await b.getByRole("button", { name: "أخفِ طلب 1" }).click();
  await expect(b.getByText("ما انحفظ التغيير")).toBeVisible();
  await b.unroute("**/rest/v1/rpc/**");
  await b.getByRole("button", { name: "أخفِ طلب 1" }).click();
  await expect(b.getByText("ما فيه طلبات تنتظر")).toBeVisible();
  await expect(b.getByText("انقطع الاتصال")).toHaveCount(0);

  await go(page, "شاشة التحضير");
  await expect(page.getByRole("heading", { name: "تحضير الشمال (0)" })).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "أوقف شاشة التحضير" }).click();
  await expect(page.getByRole("button", { name: "شغّل شاشة التحضير" })).toBeVisible();
  await b.reload();
  await expect(b.getByText("الشاشة موقوفة")).toBeVisible();
});
