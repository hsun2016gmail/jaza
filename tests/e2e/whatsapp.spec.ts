import { expect, test, type Page } from "@playwright/test";
import { fits, login } from "./helpers";

const link = async (page: Page, name: string) =>
  new URL((await page.getByRole("link", { name }).getAttribute("href"))!);
const enter = async (page: Page, name: string) => {
  await login(page, name);
  await expect(page.getByRole("button", { name: "خروج" })).toBeVisible();
};

test("الإيصال: رقم العميل يفتح محادثته، والرقم الغلط ينرفض", async ({ page, context }) => {
  await context.route("https://wa.me/**", (r) => r.fulfill({ body: "ok" }));
  await enter(page, "cashier1");
  await page.goto("/receipts/00000000-0000-4000-8000-000000000001");
  const phone = page.getByLabel("جوال العميل (اختياري)");
  await expect(phone).toBeVisible();
  expect((await link(page, "إرسال بالواتساب")).pathname).toBe("/"); // بدون رقم: يختار من واتساب

  for (const [typed, number] of [
    ["0501234567", "966501234567"],
    ["٠٥٠١٢٣٤٥٦٧", "966501234567"],
    ["501234567", "966501234567"],
    ["+966 50 123 4567", "966501234567"],
    ["00966501234567", "966501234567"],
    ["+97450123456", "97450123456"],
  ]) {
    await phone.fill(typed);
    const url = await link(page, "إرسال بالواتساب");
    expect(url.pathname, typed).toBe(`/${number}`);
    expect(url.searchParams.get("text")).toContain("الإجمالي: 40 ر.س");
  }
  for (const wrong of ["050123", "0111234567", "abc", "+9665012345"]) {
    await phone.fill(wrong);
    await page.getByRole("link", { name: "إرسال بالواتساب" }).click();
    await expect(page.getByText("رقم الجوال غير صحيح")).toBeVisible();
    expect(context.pages()).toHaveLength(1);
  }
  await phone.fill("0501234567");
  await expect(page.getByText("رقم الجوال غير صحيح")).toHaveCount(0);
  const [chat] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("link", { name: "إرسال بالواتساب" }).click(),
  ]);
  expect(chat.url()).toContain("wa.me/966501234567");
  expect(await fits(page)).toBe(true);
});

test("تقرير المالك في واتساب مطابق للشاشة، والكاشير يرسل فرعه فقط", async ({ page, browser }) => {
  await enter(page, "owner");
  await page.goto("/report?day=2026-01-15");
  const text = (await link(page, "إرسال التقرير بالواتساب")).searchParams.get("text")!;
  const [head, all, ...branches] = text.split("\n\n");
  expect(head).toBe("صالون التجربة\nتقرير الخميس، 15 يناير 2026");
  expect(all.split("\n")).toEqual([
    "*إجمالي الفرعين*", "المبيعات: 180.50 ر.س", "عدد العمليات: 4", "كاش: 90 ر.س", "شبكة: 65 ر.س", "تحويل: 25.50 ر.س",
    "الحلاقين:", "- خالد: 105 ر.س (2)", "- رامي: 50 ر.س (1)", "- ياسر: 25.50 ر.س (1)", "ملغاة: 1، بقيمة 700 ر.س",
  ]);
  expect(branches).toHaveLength(2);
  expect(await fits(page)).toBe(true);

  const cashier = await (await browser.newContext()).newPage();
  await enter(cashier, "cashier2");
  await cashier.goto("/report?day=2026-01-15");
  const own = (await link(cashier, "إرسال التقرير بالواتساب")).searchParams.get("text")!;
  expect(own).toContain("*فرع النرجس*");
  expect(own).not.toMatch(/العليا|إجمالي|خالد/);
});
