import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { addDays, businessDay } from "../../lib/day";
import { api, fits, go, login, PASSWORD, signedIn } from "./helpers";

async function shop() {
  const id = randomUUID().slice(0, 8);
  const email = `ai-${id}@example.com`;
  const user = (await api("/auth/v1/signup", { email, password: PASSWORD })).user.id as string;
  const org = (await api("/rest/v1/rpc/finish_signup", { p_user_id: user, p_org: `محل ${id}`, p_owner: "سارة", p_phone: "966500000074" })) as string;
  return { email, user, org, id };
}

test("JAZA AI: ملخص وتنبيهات وأسئلة من البيانات الفعلية للمنشأة فقط", async ({ page }) => {
  test.setTimeout(60_000);
  const { email, user, org, id } = await shop();
  await login(page, email);
  await signedIn(page);
  await go(page, "JAZA AI");
  // منشأة جديدة: ما نخترع شيئاً
  await expect(page.getByText("البيانات ما تكفي للحكم")).toBeVisible();
  await expect(page.getByText("نحتاج أسبوعين من المبيعات")).toBeVisible();

  const [a, b] = await api("/rest/v1/branches", [{ org_id: org, name: "العليا" }, { org_id: org, name: "النرجس" }]);
  const [w] = await api("/rest/v1/barbers", { org_id: org, branch_id: a.id, name: "خالد" });
  const today = businessDay(new Date(), "Asia/Riyadh", 5);
  let no = 0;
  const sale = (ago: number, branch: { id: string; name: string }, total: number, payment = "cash") => ({
    org_id: org, branch_id: branch.id, branch_name: branch.name, receipt_no: ++no, cashier_id: user, cashier_name: "سارة", payment, total,
    barber_id: branch === a ? w.id : null, barber_name: branch === a ? "خالد" : null,
    business_day: addDays(today, -ago), created_at: new Date(Date.now() - ago * 86_400_000 - 1000).toISOString(), request_id: randomUUID(),
  });
  const range = (from: number, to: number) => Array.from({ length: from - to + 1 }, (_, i) => from - i);
  await api("/rest/v1/sales", [...range(14, 8).map((d) => sale(d, a, 20_000)), ...range(7, 1).map((d) => sale(d, a, 10_000)), sale(0, a, 7000, "card"), sale(0, b, 3000)]);

  await page.reload();
  await expect(page.getByText(/المبيعات نزلت 50%/)).toBeVisible();
  await expect(page.getByText("يحتاج انتباهك: 1")).toBeVisible();
  await expect(page.getByRole("region", { name: /ملخص اليوم/ })).toContainText(/100\sر\.س/);
  expect(await fits(page)).toBe(true);

  await page.getByRole("link", { name: "كم مبيعات اليوم؟" }).click();
  const sales = page.getByRole("region", { name: /^مبيعات / }).first();
  await expect(sales).toContainText(/100\sر\.س/);
  await expect(sales).toContainText(/شبكة70\sر\.س/);
  await expect(sales.getByRole("row", { name: /خالد 1 70\sر\.س/ })).toBeVisible();
  for (const [question, region, text] of [
    ["كم مبيعات الشهر؟", /^مبيعات /, "العمليات"],
    ["وين راحت المصاريف؟", /^مصاريف /, "ما فيه مصاريف مسجلة"],
    ["كم صافي الشهر؟", /^صافي /, "ما تحدد راتب خالد"],
    ["كيف كان الشهر الماضي؟", /^صافي /, "المبيعات"],
    ["أي فرع أفضل؟", /^الفروع/, "النرجس"],
    ["كم باقي للموظفين؟", /^مستحقات/, "ما تحدد راتب خالد"],
    ["مين عليه ديون؟", /^ديون العملاء/, "ما فيه ديون مفتوحة"],
    ["وش المهام المفتوحة؟", /^المهام/, "0 مفتوحة"],
    ["تقرير اليوم", /^الفروع/, "العليا"],
    ["تقرير الأسبوع", /^الأكثر مبيعاً/, ""],
    ["تقرير الشهر", /^صافي /, "الإيجار والثابت"],
  ] as const) {
    await page.getByRole("link", { name: question }).click();
    await expect(page.getByRole("link", { name: question })).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("region", { name: region }).first()).toContainText(text);
    expect(await fits(page), question).toBe(true);
  }
  await page.goto("/ai?q=constructor"); // سؤال غير موجود
  await expect(page.getByRole("heading", { name: "JAZA AI" })).toBeVisible();

  // منشأة ثانية ما تشوف شيئاً، والكاشير ما يدخل
  const other = await shop();
  await page.context().clearCookies();
  await login(page, other.email);
  await signedIn(page);
  await page.goto("/ai?q=branches");
  await expect(page.getByText("البيانات ما تكفي للحكم")).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText("النرجس");
  const cashier = `ai-c-${id}@example.com`;
  const cid = (await api("/auth/v1/signup", { email: cashier, password: PASSWORD })).user.id;
  await api("/rest/v1/profiles", { user_id: cid, org_id: org, role: "cashier", branch_id: a.id, name: "كاشير" });
  await page.context().clearCookies();
  await login(page, cashier);
  await signedIn(page);
  await page.goto("/ai?q=profit");
  await expect(page).toHaveURL("/sell");
});
