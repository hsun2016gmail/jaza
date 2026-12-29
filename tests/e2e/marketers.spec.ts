import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, login, signedIn } from "./helpers";

test("مسوّق بالعمولة: رابطه يجيب مشتركاً، والدفعة تحسب عمولته، ثم تنصرف له", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const id = randomUUID().slice(0, 8);
  const [name, code, shop] = [`أحمد ${id}`, `m${id}`, `كوفي ${id}`];
  const save = () => page.getByRole("button", { name: "حفظ" }).click();
  await login(page, "owner");
  await signedIn(page);
  await page.goto("/hq");
  expect(await fits(page)).toBe(true);
  await page.getByRole("link", { name: "المسوّقون" }).click();
  await page.getByRole("link", { name: "أضف مسوّقاً" }).click();
  await page.getByLabel("اسم المسوّق").fill(name);
  await page.getByLabel("جواله").fill("0501234567");
  await page.getByLabel("الكود").fill("كود");
  await page.getByLabel("نسبة العمولة %").fill("٢٠");
  await save();
  await expect(page.getByText("الكود من 3 إلى 20 حرفاً")).toBeVisible();
  await page.getByLabel("الكود").fill(code.toUpperCase());
  expect(await fits(page)).toBe(true);
  await save();
  const numbers = page.getByRole("region", { name: "أرقامه" });
  await expect(numbers).toContainText(`/?ref=${code}`);
  await expect(numbers.getByRole("link", { name: "أرسل له الروابط بالواتساب" })).toHaveAttribute("href", /^https:\/\/wa\.me\/966501234567\?text=/);
  const mine = (await numbers.getByRole("link", { name: "/p/" }).getAttribute("href"))!;
  expect(await fits(page)).toBe(true);

  // محل يسجّل من الرابط
  const s = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await s.goto(`/?ref=${code}`);
  await s.getByRole("link", { name: "ابدأ تجربتك المجانية" }).first().click();
  await expect(s.getByText(`دعوة بكود: ${code}`)).toBeVisible();
  await s.getByLabel("النشاط").selectOption({ label: "كوفي" });
  for (const [label, value] of [["اسم المنشأة", shop], ["اسمك", "فهد"], ["جوالك", "0501234567"], ["بريدك", `mk-${id}@example.com`], ["كلمة المرور", "first-pass-1"]]) await s.getByLabel(label, { exact: true }).fill(value);
  await s.getByRole("button", { name: "ابدأ التجربة" }).click();
  await signedIn(s);

  // دفعة 99 ريال: عمولتها 19.80
  await page.goto("/hq/subscribers");
  await page.getByRole("link", { name: shop }).click();
  await expect(page.getByLabel("جاء عن طريق").locator("option:checked")).toHaveText(name);
  await page.getByRole("link", { name: "سجّل دفعة" }).click();
  await page.getByLabel("المبلغ بالريال").fill("99");
  await save();
  await expect(page.getByRole("region", { name: "دفعات الاشتراك" })).toContainText("99 ر.س");
  await page.goto("/hq/marketers");
  await expect(page.getByRole("listitem").filter({ hasText: name })).toContainText("له 19.80 ر.س");

  const m = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await m.goto(mine);
  await expect(m.getByRole("region", { name: "المستحق لك الآن" })).toContainText("19.80 ر.س");
  await expect(m.getByRole("img", { name: "باركود رابط التسويق" })).toBeVisible();
  await expect(m.getByText(shop)).toHaveCount(0);
  expect(await fits(m)).toBe(true);

  await page.getByRole("link", { name }).click();
  await page.getByRole("link", { name: "سجّل دفع" }).click();
  await expect(page.getByLabel("المبلغ بالريال")).toHaveValue("19.8");
  await page.getByLabel("المبلغ بالريال").fill("20");
  await save();
  await expect(page.getByText("المبلغ أكثر من المستحق له")).toBeVisible();
  await page.getByLabel("المبلغ بالريال").fill("19.80");
  await save();
  await expect(numbers).toContainText("المستحق له: 0 ر.س");
  await m.reload();
  await expect(m.getByRole("region", { name: "المستحق لك الآن" })).toContainText("وصلك19.80 ر.س");
  await page.getByLabel("مفعّل").uncheck();
  await save();
  await expect(page.getByRole("listitem").filter({ hasText: name })).toContainText("موقوف");
  await m.reload();
  await expect(m.getByText("رابطك موقوف")).toBeVisible();
});
