import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, login, PASSWORD } from "./helpers";

test("الصلاحيات: المالك يختار الدور، والموظف يشوف شاشاته فقط، والتغيير يسري فوراً", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const id = randomUUID().slice(0, 8);
  const [email, staff] = [`po-${id}@example.com`, `ps-${id}@example.com`];
  const user = async (e: string) => (await api("/auth/v1/signup", { email: e, password: PASSWORD })).user.id as string;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: await user(email), p_org: `محل ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  const [branch] = await api("/rest/v1/branches", { org_id: org, name: "الشمال" });
  await api("/rest/v1/barbers", { org_id: org, branch_id: branch.id, name: "خالد" });
  await api("/rest/v1/services", { org_id: org, name: "قص", price: 4000 });
  const save = () => page.getByRole("button", { name: "حفظ" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "سعد" });

  await login(page, email);
  await expect(page.getByText("ناصر، المالك")).toBeVisible();
  await page.goto("/manage/cashiers/new");
  await page.getByLabel("اسم الموظف").fill("سعد");
  await page.getByLabel("الفرع").selectOption({ label: "الشمال" });
  await page.getByLabel("البريد").fill(staff);
  await page.getByLabel("كلمة المرور").fill(PASSWORD);
  await expect(page.getByRole("button", { name: "كاشير", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "محاسب" }).click();
  await expect(page.getByLabel("تسجيل البيع")).not.toBeChecked();
  for (const p of ["التقرير وكل الإيصالات", "المصاريف"]) await page.getByLabel(p).uncheck();
  await page.getByLabel("إعطاء خصم").check(); // صلاحية بدون شاشة
  await save();
  await expect(page.getByText("اختر البيع أو التقرير أو المصاريف أو المخزون أو التحضير مع هذه الصلاحيات")).toBeVisible();
  await page.getByRole("button", { name: "محاسب" }).click();
  expect(await fits(page)).toBe(true);
  await save();
  await expect(row).toContainText("محاسب، الشمال");

  const s = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  const tabs = s.getByRole("navigation", { name: "القائمة الرئيسية" }).getByRole("link");
  await login(s, staff);
  await expect(s).toHaveURL("/report");
  await expect(s.getByText("سعد، محاسب الشمال")).toBeVisible();
  await expect(tabs).toHaveText(["الإيصالات", "التقرير", "المصاريف"]);
  for (const path of ["/sell", "/manage/cashiers", "/accounts"]) {
    await s.goto(path);
    await expect(s).toHaveURL("/report");
  }

  await row.getByRole("link").click();
  await expect(page.getByRole("button", { name: "محاسب" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "كاشير بيع فقط" }).click();
  await save();
  await expect(row).toContainText("كاشير بيع فقط");
  await s.goto("/report");
  await expect(s).toHaveURL("/sell");
  await expect(tabs).toHaveText(["البيع", "الإيصالات"]);
  await s.getByRole("button", { name: /^قص/ }).click();
  await s.getByText("كاش", { exact: true }).click();
  await s.getByRole("button", { name: "إتمام البيع" }).click();
  await expect(s.getByText("تم تسجيل العملية")).toBeVisible();
  await expect(s.getByRole("button", { name: "إلغاء العملية" })).toHaveCount(0);
  await s.goto("/expenses/new");
  await expect(s).toHaveURL("/sell");
  await s.goto("/receipts");
  await expect(s.getByText("تظهر لك عملياتك أنت اليوم")).toBeVisible();

  await row.getByRole("link").click();
  await page.getByLabel("إلغاء عمليات اليوم").check();
  await expect(page.getByText("صلاحيات خاصة لهذا الموظف")).toBeVisible();
  await save();
  await expect(row).toContainText("موظف، الشمال");
  await s.getByRole("link", { name: /إيصال 1/ }).click();
  await expect(s.getByRole("button", { name: "إلغاء العملية" })).toBeVisible();
});
