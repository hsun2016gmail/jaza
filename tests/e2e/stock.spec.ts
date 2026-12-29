import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, go, login, PASSWORD, signedIn } from "./helpers";

test("المخزون من الصفر: صنف وجرد ومكونات وبيع وإلغاء وتنبيه وصور", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const id = randomUUID().slice(0, 8);
  const [email, staff] = [`st-${id}@example.com`, `sk-${id}@example.com`];
  const user = async (e: string) => (await api("/auth/v1/signup", { email: e, password: PASSWORD })).user.id as string;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: await user(email), p_org: `كوفي ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  await api(`/rest/v1/organizations?id=eq.${org}`, { activity: "cafe", sell_without_worker: true }, "PATCH");
  const [north] = await api("/rest/v1/branches", { org_id: org, name: "الشمال" });
  await api("/rest/v1/branches", { org_id: org, name: "الجنوب" });
  const extra = (name: string) => [{ name, price: 200 }];
  await api("/rest/v1/services", { org_id: org, name: "لاتيه", price: 1500, extras: extra("حليب شوفان") });
  await api("/rest/v1/profiles", { user_id: await user(staff), org_id: org, role: "cashier", branch_id: north.id, name: "سعد", permissions: ["sell", "stock"] });
  const save = () => page.getByRole("button", { name: "حفظ" }).click();
  const levels = page.getByRole("region", { name: "الكميات" });

  await login(page, email);
  await signedIn(page);
  await go(page, "المخزون", "الأصناف والكميات");
  await expect(page.getByText("أضف أصنافك مثل الحليب")).toBeVisible();
  const add = async (name: string, unit: string, low: string) => {
    await page.goto("/stock/new");
    await page.getByLabel("اسم الصنف").fill(name);
    await page.getByLabel("ينقاس بـ").selectOption(unit);
    await page.getByLabel("حد التنبيه (اختياري)").fill(low);
    if (unit === "ml") await page.locator("input[type=file]").setInputFiles("app/apple-icon.png");
    if (unit === "ml") await expect(page.getByRole("img", { name: "الصورة الجديدة" })).toBeVisible();
    expect(await fits(page)).toBe(true);
    await save();
    await expect(page.getByRole("heading", { name })).toBeVisible();
  };
  await add("شوفان", "ml", "");
  await add("كوب", "piece", "");
  await add("حليب", "ml", "١");
  await expect(levels).toContainText("التنبيه عند 1 لتر");

  // جرد 1.2 لتر، ثم نقل 0.1 للجنوب
  await page.getByRole("button", { name: "جرد" }).click();
  await page.getByLabel("الفرع").selectOption({ label: "الشمال" });
  await save();
  await expect(page.getByText("اكتب الكمية بشكل صحيح")).toBeVisible();
  await page.getByLabel("الكمية الموجودة فعلاً").fill("١٫٢");
  await save();
  await expect(page.getByText("انحفظ: جرد")).toBeVisible();
  await expect(levels).toContainText("الشمال1.2 لتر");
  await page.getByRole("button", { name: "نقل" }).click();
  await page.getByLabel("من فرع").selectOption({ label: "الشمال" });
  await page.getByLabel("إلى فرع").selectOption({ label: "الجنوب" });
  await page.getByLabel("الكمية المنقولة").fill("100");
  await page.getByLabel("الوحدة").selectOption({ label: "مل" });
  await save();
  await expect(levels).toContainText("الشمال1,100 مل".replace("1,100 مل", "1.1 لتر"));
  await expect(levels).toContainText("الجنوب100 مل");
  expect(await fits(page)).toBe(true);

  await go(page, "المخزون", "مكونات المنتجات");
  await page.getByRole("link", { name: /لاتيه/ }).click();
  const line = async (group: string, n: number, item: string, qty: string) => {
    await page.getByRole("button", { name: `${group}: أضف صنفاً` }).click();
    await page.getByLabel(`${group}: الصنف ${n}`).selectOption({ label: item });
    await page.getByLabel(`${group}: الكمية ${n}`).fill(qty);
  };
  const base = "الأساس (مع كل بيعة)";
  await line(base, 1, "حليب (مل)", "200");
  await line(base, 2, "حليب (مل)", "1");
  await save();
  await expect(page.getByText("فيه صنف مكرر في نفس القسم")).toBeVisible();
  await page.getByLabel(`${base}: الصنف 2`).selectOption({ label: "كوب (حبة)" });
  await line("حليب شوفان", 1, "شوفان (مل)", "200");
  await line("حليب شوفان", 2, "حليب (مل)", "200");
  await page.getByLabel("حليب شوفان: يزيد أو ينقص 2").selectOption({ label: "ينقص" });
  expect(await fits(page)).toBe(true);
  await save();
  await expect(page.getByRole("link", { name: /لاتيه/ })).toContainText("حليب 200 مل");
  await expect(page.getByRole("link", { name: /لاتيه/ })).toContainText("وفروق الأنواع والإضافات");

  // صورة المنتج تظهر في شاشة البيع
  await go(page, "المنتجات");
  await page.getByRole("link", { name: /لاتيه/ }).click();
  await page.locator("input[type=file]").setInputFiles("app/apple-icon.png");
  await expect(page.getByRole("img", { name: "الصورة الجديدة" })).toBeVisible();
  await save();
  await expect(page.getByRole("listitem").locator("img")).toBeVisible();

  // الموظف يبيع: عادي وبالشوفان، ويشوف مخزون فرعه فقط
  const s = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await login(s, staff);
  await expect(s).toHaveURL("/sell");
  const photo = s.getByRole("button", { name: /^.?\s*لاتيه/ }).locator("img");
  await expect(photo).toBeVisible();
  expect((await s.request.get((await photo.getAttribute("src"))!)).headers()["content-type"]).toBe("image/jpeg");
  expect(await fits(s)).toBe(true);
  for (const oat of [false, true]) {
    await s.getByRole("button", { name: /لاتيه/ }).first().click();
    if (oat) await s.getByText("حليب شوفان").click();
    await s.getByRole("button", { name: /أضف للطلب/ }).click();
  }
  await s.getByText("كاش", { exact: true }).click();
  await s.getByRole("button", { name: "إتمام البيع" }).click();
  await expect(s.getByText("تم تسجيل العملية")).toBeVisible();
  await s.getByRole("link", { name: "المخزون" }).click();
  const milk = s.getByRole("listitem").filter({ hasText: /^حليب/ });
  await expect(milk).toContainText("الشمال900 مل، قارب يخلص");
  await expect(s.getByText("الجنوب")).toHaveCount(0);
  await expect(s.getByRole("listitem").filter({ hasText: "شوفان" })).toContainText("−200 مل، خلص");
  await expect(s.getByRole("link", { name: "أضف صنفاً" })).toHaveCount(0);
  await milk.getByRole("link").click();
  await expect(s.getByRole("button", { name: "نقل" })).toHaveCount(0);
  await expect(s.getByRole("listitem").first()).toContainText("بيع");
  expect(await fits(s)).toBe(true);
  for (const path of ["/stock/new", "/stock/recipes"]) {
    await s.goto(path);
    await expect(s).toHaveURL("/sell");
  }

  await page.goto("/home");
  await expect(page.getByRole("link", { name: /أصناف قاربت تخلص: 4/ })).toBeVisible(); // الجنوب 100 مل تحت الحد أيضاً
  await go(page, "المخزون", "الأصناف والكميات");
  const sent = decodeURIComponent((await page.getByRole("link", { name: "إرسال الناقص بالواتساب" }).getAttribute("href"))!);
  expect(sent).toContain("- حليب: باقي 900 مل");
  await go(page, "الإيصالات");
  await page.getByRole("link", { name: /إيصال 1/ }).click();
  await page.getByRole("button", { name: "إلغاء العملية" }).click();
  await page.getByLabel("سبب الإلغاء").fill("تجربة");
  await page.getByRole("button", { name: "تأكيد الإلغاء" }).click();
  await expect(page.getByRole("article")).toContainText("عملية ملغاة");
  await go(page, "المخزون", "الأصناف والكميات");
  await expect(page.getByRole("listitem").filter({ hasText: /^حليب/ })).toContainText("الشمال1.1 لتر");
});
