import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, login, PASSWORD, signedIn } from "./helpers";

test("مبيعات اليوم بالمسح الضوئي: صورة تعبّي المبالغ وتقارنها بكشف الجهاز، وتنحفظ وتنلغي مرة وحدة", async ({ page }) => {
  test.setTimeout(45_000);
  const id = randomUUID().slice(0, 8);
  const email = `sheet-${id}@example.com`;
  const user = (await api("/auth/v1/signup", { email, password: PASSWORD })).user.id as string;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: user, p_org: `صالون ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  const [branch] = await api("/rest/v1/branches", { org_id: org, name: "الضاحية" });
  await api("/rest/v1/barbers", { org_id: org, branch_id: branch.id, name: "عامر" });
  await api("/rest/v1/services", { org_id: org, name: "قص", price: 1500 });
  await login(page, email);
  await signedIn(page);

  // مقفلة لغير منشأة صاحب النظام
  await page.goto("/sell/sheet");
  await expect(page).toHaveURL("/sell");
  await expect(page.getByRole("link", { name: "مبيعات اليوم" })).toHaveCount(0);
  await api(`/rest/v1/organizations?id=eq.${org}`, { sheet_on: true }, "PATCH");
  await page.reload();
  await page.getByRole("link", { name: "مبيعات اليوم" }).click();

  await page.locator("input[type=file]").setInputFiles("app/icon.png");
  const card = page.getByLabel("شبكة", { exact: true });
  await expect(card).toHaveValue("10 15 15 55 25 15 40 25 30");
  await expect(page.getByLabel("كاش", { exact: true })).toHaveValue("15");
  await expect(page.getByText(/كشف الجهاز 230\sر\.س، عمليات 9: مطابق للشبكة/)).toBeVisible();
  await expect(page.getByText(/المكتوب في الورقة 245\sر\.س: مطابق للإجمالي/)).toBeVisible();
  await expect(page.getByText("ما تأكدنا من: 55")).toBeVisible();
  expect(await fits(page)).toBe(true);
  await card.fill("١٠ ١٥ خمسة");
  await expect(page.getByText("«خمسة» مو مبلغ")).toBeVisible();
  await card.fill("١٠ ١٥");
  await expect(page.getByText(/والشبكة هنا 25\sر\.س، عمليات 2/)).toBeVisible();
  await card.fill("10 15 15 55 25 15 40 25 30");
  await page.getByRole("button", { name: /احفظ 245\sر\.س/ }).click();
  await expect(page.getByText(/انحفظت مبيعات عامر: 245\sر\.س/)).toBeVisible();
  await expect(card).toHaveCount(0); // تبدأ من جديد بزر المسح

  // تدخل التقرير بعددها، ونفسها ما تتكرر
  await page.goto("/report");
  await expect(page.getByRole("main")).toContainText(/245\sر\.س/);
  await expect(page.getByRole("main")).toContainText(/230\sر\.س/);
  await page.goto("/sell/sheet");
  await page.getByRole("button", { name: "أو اكتب المبالغ بيدك" }).click();
  await card.fill("30 25 40 15 25 55 15 15 10");
  await page.getByLabel("كاش", { exact: true }).fill("15");
  await page.getByRole("button", { name: /احفظ 245/ }).click();
  await expect(page.getByText("هذه المبيعات مسجّلة من قبل")).toBeVisible();
  await page.getByText("إلغاء هذه المبيعات").click();
  await page.getByLabel("سبب الإلغاء").fill("ورقة غلط");
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "ألغِ كل عملياتها" }).click();
  await expect(page.getByRole("heading", { name: "المسجّل اليوم وأمس" })).toHaveCount(0);
});
