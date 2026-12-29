import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, login, PASSWORD } from "./helpers";

test("لوحة المالك: أرقام اليوم والمقارنة والأسبوع والمزايا", async ({ page }) => {
  test.setTimeout(30_000);
  const id = randomUUID().slice(0, 8);
  const email = `home-${id}@example.com`;
  const owner = (await api("/auth/v1/signup", { email, password: PASSWORD })).user.id;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: owner, p_org: `محل ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  await login(page, email);
  const next = page.locator('[aria-current="step"]');
  await expect(next).toHaveText(/أضف فرعك/);
  await expect(page.getByText("ما فيه مبيعات سابقة للمقارنة").first()).toBeVisible();
  expect(await fits(page)).toBe(true);

  const [one, two] = await api("/rest/v1/branches", [{ org_id: org, name: "فرع أ" }, { org_id: org, name: "فرع ب" }]);
  const [cut] = await api("/rest/v1/services", { org_id: org, name: "قص", price: 4000 });
  await page.reload();
  await expect(next).toHaveText(/أضف الحلاقين/);
  const [barber] = await api("/rest/v1/barbers", { org_id: org, branch_id: one.id, name: "خالد" });
  const now = Date.now();
  const day = (ago: number) => new Date(now - ago * 864e5 + 3 * 36e5 - 5 * 36e5).toISOString().slice(0, 10);
  const sale = (receipt_no: number, ago: number, total: number, branch = one) => ({
    org_id: org, branch_id: branch.id, branch_name: branch.name, receipt_no, barber_id: barber.id, barber_name: "خالد", cashier_id: owner, cashier_name: "ناصر",
    payment: "cash", total, business_day: day(ago), created_at: new Date(now - ago * 864e5 - 1000).toISOString(), request_id: randomUUID(),
  });
  const [first] = await api("/rest/v1/sales", [sale(1, 0, 12000), sale(2, 1, 8000), sale(3, 8, 10000)]);
  await api("/rest/v1/sale_items", { sale_id: first.id, service_id: cut.id, service_name: "قص", price: 4000, qty: 3 });

  await page.reload();
  const today = page.getByRole("region", { name: "مبيعات اليوم" });
  await expect(today).toContainText("120 ر.س");
  await expect(today).toContainText("أعلى 50% من أمس");
  const week = page.getByRole("region", { name: "آخر 7 أيام" });
  await expect(week).toContainText("200 ر.س");
  await expect(week).toContainText("أعلى 100%");
  await expect(week.getByRole("list", { name: "مبيعات آخر 7 أيام" }).getByRole("listitem")).toHaveCount(7);
  await week.getByText("عرض كجدول").click();
  await expect(week.getByRole("row")).toHaveCount(8);
  await expect(page.getByRole("region", { name: "الأكثر مبيعاً هذا الأسبوع" })).toContainText("3 مرة");
  await expect(page.getByRole("region", { name: "أفضل الحلاقين هذا الأسبوع" })).toContainText("خالد");
  await expect(page.getByRole("region", { name: "الفروع اليوم" })).toContainText(two.name);
  await expect(page.getByRole("region", { name: "مزايا عندك ما استخدمتها" }).getByRole("link")).toHaveCount(6);
  expect(await fits(page)).toBe(true);
});

test("الكاشير ما يشوف اللوحة، والباقي ينحسب له", async ({ page }) => {
  await login(page, "cashier1");
  await expect(page.getByRole("heading", { name: /عملية جديدة/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "الرئيسية" })).toHaveCount(0);
  await page.goto("/home");
  await expect(page).toHaveURL("/sell");
  await page.getByRole("button", { name: /^ذقن/ }).click();
  await page.getByText("كاش", { exact: true }).click();
  await page.getByRole("button", { name: "50", exact: true }).click();
  await expect(page.getByText("الباقي للعميل: 25 ر.س")).toBeVisible();
  await page.getByLabel("المبلغ المستلم").fill("20");
  await expect(page.getByText("ناقص 5 ر.س")).toBeVisible();
  expect(await fits(page)).toBe(true);
});
