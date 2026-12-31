import { expect, test } from "@playwright/test";
import { fits, go, login, signedIn } from "./helpers";

test("قائمة المالك: كل رابط فيها يفتح شاشته ويتعلّم عليها، والأقسام تنفتح وتنقفل", async ({ page }) => {
  test.setTimeout(60_000);
  await login(page, "other");
  await signedIn(page);
  const phone = await page.getByRole("button", { name: "القائمة", exact: true }).isVisible();
  const nav = page.getByRole("navigation", { name: "القائمة الرئيسية" });
  const open = async () => {
    if (phone) await page.getByRole("button", { name: "القائمة", exact: true }).click();
  };
  const links: [string, ...string[]][] = [
    ["/sell", "البيع"],
    ["/ai", "JAZA AI"],
    ["/receipts", "الإيصالات"],
    ["/report", "التقارير", "التقرير اليومي"],
    ["/report/review", "التقارير", "قائمة المراجعة"],
    ["/accounts", "التقارير", "صافي الشهر"],
    ["/manage/services", "المنتجات والخدمات"],
    ["/manage/menu", "المنيو"],
    ["/stock", "المخزون", "الأصناف والكميات"],
    ["/stock/recipes", "المخزون", "مكونات المنتجات والخدمات"],
    ["/expenses", "المصاريف والرواتب", "المصاريف"],
    ["/accounts/wages", "المصاريف والرواتب", "الرواتب والنسب"],
    ["/accounts/fixed", "المصاريف والرواتب", "الإيجار والثابت"],
    ["/debts", "ديون العملاء"],
    ["/tasks", "المهام والتذكيرات", "المهام"],
    ["/reminders", "المهام والتذكيرات", "التذكيرات"],
    ["/ai/log", "المهام والتذكيرات", "سجل العمليات"],
    ["/manage/barbers", "الموظفون", "العمال"],
    ["/manage/cashiers", "الموظفون", "الفريق والصلاحيات"],
    ["/manage/attendance", "البصمة والحضور"],
    ["/manage/loyalty", "العملاء والولاء"],
    ["/manage/branches", "الإعدادات", "الفروع"],
    ["/manage/shop", "الإعدادات", "الشعار وبيانات المحل"],
    ["/manage/settings", "الإعدادات", "النشاط والخصم"],
    ["/support", "الدعم والمشاكل"],
    ["/home", "الرئيسية"],
  ];
  for (const [path, ...names] of links) {
    await go(page, ...names);
    await expect(page).toHaveURL(new RegExp(`${path}(\\?.*)?$`));
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await open();
    await expect(nav.locator("[aria-current]")).toHaveText([names.at(-1)!]); // القسم مفتوح والرابط الحالي واحد
    if (phone) await page.getByRole("button", { name: "إغلاق القائمة" }).click();
  }

  await open();
  const settings = nav.getByRole("button", { name: "الإعدادات" });
  if ((await settings.getAttribute("aria-expanded")) === "false") await settings.click();
  await expect(nav.getByRole("link", { name: "الفروع" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "المشتركون" })).toHaveCount(0);
  await settings.click();
  await expect(nav.getByRole("link", { name: "الفروع" })).toHaveCount(0);
  expect(await fits(page)).toBe(true);
  if (phone) {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await open();
    await page.mouse.click(10, 400); // الظل خارج القائمة
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("banner").getByRole("link", { name: "بيع", exact: true }).click();
    await expect(page).toHaveURL("/sell");
    await open();
  }
  await page.getByRole("button", { name: "خروج" }).click();
  await expect(page).toHaveURL("/login");
});
