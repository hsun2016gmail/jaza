import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { api, fits, login, PASSWORD } from "./helpers";

/** ورشة صيانة بفرع وفني وخدمة بـ 100 ريال وكاشير */
async function workshop() {
  const id = randomUUID().slice(0, 8);
  const [email, cashier] = [`ws-${id}@example.com`, `wc-${id}@example.com`];
  const user = async (e: string) => (await api("/auth/v1/signup", { email: e, password: PASSWORD })).user.id as string;
  const owner = await user(email);
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: owner, p_org: `ورشة ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  const [branch] = await api("/rest/v1/branches", { org_id: org, name: "الفرع" });
  await api("/rest/v1/barbers", { org_id: org, branch_id: branch.id, name: "أنور" });
  await api("/rest/v1/services", { org_id: org, name: "تغيير زيت", price: 10000 });
  await api("/rest/v1/profiles", { user_id: await user(cashier), org_id: org, role: "cashier", branch_id: branch.id, name: "زياد" });
  return { email, cashier };
}
const total = (page: Page) => page.getByLabel("الإجمالي", { exact: true });
const finish = (page: Page) => page.getByRole("button", { name: "إتمام البيع" }).click();
const choose = (page: Page, name: string) => page.getByText(name, { exact: true }).click();
async function enter(page: Page, name: string) {
  await login(page, name);
  await expect(page.getByRole("button", { name: "خروج" })).toBeVisible();
  await page.goto("/sell");
  await expect(page.getByRole("heading", { name: /عملية جديدة/ })).toBeVisible();
}

test("ورشة صيانة: كلمات النشاط والخصم وحد الكاشير والبيع بدون فني", async ({ page, browser }) => {
  test.setTimeout(45_000);
  const { email, cashier } = await workshop();
  const theirs = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await enter(theirs, cashier);
  await expect(theirs.getByRole("button", { name: "أضف خصماً" })).toHaveCount(0); // الحد يبدأ صفر

  await enter(page, email);
  await page.getByRole("link", { name: "الإدارة" }).click();
  await page.getByRole("link", { name: "إعدادات المنشأة: النشاط والخصم" }).click();
  await page.getByLabel("النشاط").selectOption({ label: "صيانة" });
  await page.getByLabel("أقصى خصم للكاشير").fill("150");
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("اكتب أقصى خصم بين 0 و100")).toBeVisible();
  await page.getByLabel("أقصى خصم للكاشير").fill("١٠");
  await page.getByLabel("السماح بالبيع بدون تحديد الموظف").check();
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page).toHaveURL("/manage/services");

  // الكاشير: أكثر من 10% مرفوض
  await theirs.reload();
  await expect(theirs.getByRole("group", { name: "الفني" })).toBeVisible();
  await theirs.getByRole("button", { name: /^تغيير زيت/ }).click();
  await finish(theirs);
  await expect(theirs.getByText("اختر الفني")).toBeVisible();
  await choose(theirs, "أنور");
  await choose(theirs, "كاش");
  await theirs.getByRole("button", { name: "أضف خصماً" }).click();
  await theirs.getByLabel("قيمة الخصم").fill("11");
  await expect(total(theirs)).toHaveText("100 ر.س");
  await finish(theirs);
  await expect(theirs.getByRole("alert").filter({ hasText: "أقصى خصم مسموح لك 10%" })).toBeVisible();
  await theirs.getByLabel("قيمة الخصم").fill("10");
  await theirs.getByLabel("نوع الخصم").selectOption("percent");
  await expect(total(theirs)).toHaveText("90 ر.س");
  expect(await fits(theirs)).toBe(true);
  await finish(theirs);
  const receipt = theirs.getByRole("article");
  for (const t of ["100 ر.س", "10 ر.س", "90 ر.س", "الفني", "أنور"]) await expect(receipt).toContainText(t);
  const text = decodeURIComponent((await theirs.getByRole("link", { name: "إرسال بالواتساب" }).getAttribute("href"))!);
  expect(text).toContain("الخصم: 10 ر.س\nالإجمالي: 90 ر.س");

  // المالك: خصم بدون حد، وبدون فني
  await page.goto("/sell");
  await page.getByRole("button", { name: /^تغيير زيت/ }).click();
  await choose(page, "بدون تحديد");
  await choose(page, "شبكة");
  await page.getByRole("button", { name: "أضف خصماً" }).click();
  await page.getByLabel("قيمة الخصم").fill("100");
  await finish(page);
  await expect(page.getByRole("alert").filter({ hasText: "الخصم لازم يكون أقل من المبلغ" })).toBeVisible();
  await page.getByLabel("قيمة الخصم").fill("50");
  await finish(page);
  await expect(page.getByRole("article")).toContainText("50 ر.س");
  await expect(page.getByRole("article")).not.toContainText("الفني");

  await page.getByRole("link", { name: "التقرير" }).click();
  const report = page.getByRole("region", { name: "الفرع" });
  await expect(report).toContainText("140 ر.س");
  await expect(report).toContainText("مبيعات الفنيين");
  await expect(report.getByText("خصومات (ناقصة من المبيعات)").locator("..")).toContainText("60 ر.س");
  await expect(report.getByRole("row").filter({ hasText: "بدون تحديد" })).toContainText("50 ر.س");
  const sent = decodeURIComponent((await page.getByRole("link", { name: "إرسال التقرير بالواتساب" }).getAttribute("href"))!);
  expect(sent).toContain("الخصومات: 60 ر.س\nالفنيين:");
  expect(await fits(page)).toBe(true);
  await page.getByRole("link", { name: "الإيصالات" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(2);
});

test("كوفي يسجّل بنفسه: منتجات بدل خدمات، ويبيع بدون موظف", async ({ page }) => {
  test.setTimeout(40_000);
  const id = randomUUID().slice(0, 8);
  await page.goto("/signup");
  await page.getByLabel("النشاط").selectOption({ label: "كوفي" });
  for (const [label, value] of [["اسم المنشأة", `كوفي ${id}`], ["اسمك", "نورة"], ["جوالك", "0501234567"], ["بريدك", `cafe-${id}@example.com`], ["كلمة المرور", PASSWORD]])
    await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole("button", { name: "ابدأ التجربة" }).click();
  await expect(page.getByText("نورة، المالك")).toBeVisible();
  await page.goto("/sell");
  await expect(page.getByText("أضف فرعك، ثم المنتجات.")).toBeVisible();
  await page.getByRole("link", { name: "أضف فرعاً" }).click();
  await page.getByLabel("اسم الفرع").fill("الكورنيش");
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page).toHaveURL("/manage/branches");
  await expect(page.getByRole("link", { name: "الدعم بالواتساب" })).toHaveAttribute("href", /^https:\/\/wa\.me\/9665\d{8}\?text=/);
  await page.getByRole("link", { name: "المنتجات" }).click();
  await page.getByRole("link", { name: "أضف منتجاً" }).click();
  await page.getByLabel("اسم المنتج").fill("لاتيه");
  await page.getByLabel(/^السعر/).first().fill("16");
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("لاتيه")).toBeVisible();

  await page.goto("/sell");
  await finish(page);
  await expect(page.getByText("اختر منتجاً واحداً على الأقل")).toBeVisible();
  await expect(page.getByText("الموظف", { exact: true })).toHaveCount(0);
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: /^لاتيه/ }).click();
  await choose(page, "شبكة");
  await finish(page);
  await expect(page.getByRole("article")).toContainText("لاتيه × 2");
  await expect(page.getByRole("article")).toContainText("32 ر.س");
});

test("كوفي: تصنيفات وأنواع وإضافات ورقم الطلب", async ({ page }) => {
  test.setTimeout(45_000);
  const { email } = await workshop();
  await enter(page, email);
  await page.goto("/manage/settings");
  await page.getByLabel("النشاط").selectOption({ label: "كوفي" });
  await page.getByLabel("السماح بالبيع بدون تحديد الموظف").check();
  await page.getByRole("button", { name: "حفظ" }).click();

  const add = async (name: string, price: string, category: string) => {
    await page.getByRole("link", { name: "أضف منتجاً" }).click();
    await page.getByLabel("اسم المنتج").fill(name);
    await page.getByLabel("السعر الأساسي بالريال").fill(price);
    await page.getByLabel("التصنيف (اختياري)").fill(category);
  };
  const save = () => page.getByRole("button", { name: "حفظ" }).click();
  await add("لاتيه", "16", "ساخن");
  for (const [i, name, plus] of [[1, "وسط", ""], [2, "كبير", "٣"]] as const) {
    await page.getByRole("button", { name: "أضف نوعاً" }).click();
    await page.getByLabel(`النوع ${i}`, { exact: true }).fill(name);
    await page.getByLabel(`زيادة النوع ${i} بالريال`).fill(plus);
  }
  await page.getByRole("button", { name: "أضف إضافة" }).click();
  await page.getByLabel("زيادة الإضافة 1 بالريال").fill("4");
  await save();
  await expect(page.getByText("الإضافات: اكتب الاسم جنب السعر")).toBeVisible();
  await page.getByLabel("الإضافة 1", { exact: true }).fill("حليب شوفان");
  expect(await fits(page)).toBe(true);
  await save();
  await expect(page.getByRole("listitem").filter({ hasText: "لاتيه" })).toContainText("ساخن");

  // النسخ من منتج ثاني، ثم حذف نوع
  await add("كورتادو", "14", "ساخن");
  await page.getByLabel("انسخ الأنواع والإضافات من").selectOption({ label: "لاتيه" });
  await expect(page.getByLabel("النوع 2", { exact: true })).toHaveValue("كبير");
  await page.getByRole("button", { name: "احذف النوع 2" }).click();
  await save();
  await add("كيكة", "18", "حلا");
  await save();
  await expect(page.getByRole("listitem").filter({ hasText: "كيكة" })).toBeVisible();
  await page.getByRole("link", { name: /لاتيه/ }).click();
  await expect(page.getByLabel("زيادة النوع 2 بالريال")).toHaveValue("3");

  await page.goto("/sell");
  await page.getByRole("button", { name: "حلا" }).click();
  await expect(page.getByRole("button", { name: /^لاتيه/ })).toHaveCount(0);
  await page.getByRole("button", { name: /^كيكة/ }).click();
  await page.getByRole("button", { name: "ساخن" }).click();
  const latte = page.getByRole("button", { name: /^لاتيه/ });
  await latte.click();
  await choose(page, "كبير");
  await page.getByText("حليب شوفان").click();
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "أضف للطلب، 23 ر.س" }).click();
  await latte.click();
  await page.getByRole("button", { name: "أضف للطلب، 16 ر.س" }).click();
  await page.getByRole("button", { name: "زد لاتيه (كبير، حليب شوفان)" }).click();
  await expect(total(page)).toHaveText("80 ر.س"); // 23×2 + 16 + 18
  await page.getByRole("button", { name: "أنقص كيكة" }).click();
  await expect(total(page)).toHaveText("62 ر.س");
  expect(await fits(page)).toBe(true);
  await choose(page, "بدون تحديد");
  await choose(page, "كاش");
  await finish(page);
  const receipt = page.getByRole("article");
  for (const t of ["طلب 1", "لاتيه (كبير، حليب شوفان) × 2", "46 ر.س", "لاتيه (وسط) × 1", "62 ر.س"]) await expect(receipt).toContainText(t);
  const text = decodeURIComponent((await page.getByRole("link", { name: "إرسال بالواتساب" }).getAttribute("href"))!);
  expect(text).toContain("طلب رقم 1");
  await page.getByRole("link", { name: "الإيصالات" }).click();
  await expect(page.getByRole("listitem")).toContainText("طلب 1، إيصال 1");
});
