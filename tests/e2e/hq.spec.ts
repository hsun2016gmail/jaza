import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, go, login, PASSWORD, signedIn } from "./helpers";

test("HQ: مشكلة ودفعة وموظف دعم بصلاحيته، والسجل يحفظ من سوّى وش", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const id = randomUUID().slice(0, 8);
  const [email, agent, shop] = [`hq-${id}@example.com`, `ha-${id}@example.com`, `كوفي ${id}`];
  const user = (await api("/auth/v1/signup", { email, password: PASSWORD })).user.id as string;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: user, p_org: shop, p_owner: "ناصر", p_phone: "966500000000" });
  await api(`/rest/v1/organizations?id=eq.${org}`, { created_at: "2026-01-01T00:00:00Z" }, "PATCH"); // قديم وما جهّز، فيحتاج متابعة
  const open = async (viewport = { width: 360, height: 740 }) => (await browser.newContext({ viewport })).newPage();

  // المشترك يرسل مشكلته
  const s = await open();
  await login(s, email);
  await signedIn(s);
  await go(s, "الدعم والمشاكل");
  await expect(s.getByRole("link", { name: "الدعم بالواتساب" })).toHaveAttribute("href", /^https:\/\/wa\.me\/9665\d{8}\?text=/);
  await s.getByRole("button", { name: "إرسال" }).click();
  await expect(s.getByText("اشرح المشكلة بكلمات أكثر")).toBeVisible();
  await s.getByLabel("اشرح لنا").fill(`الطابعة ما تشتغل ${id}`);
  await s.getByRole("button", { name: "إرسال" }).click();
  await expect(s.getByRole("region", { name: "رسائلك" })).toContainText("وصلتنا");
  await expect(s.getByLabel("اشرح لنا")).toHaveValue("");
  expect(await fits(s)).toBe(true);

  // المالك: موظف دعم، ثم دفعة
  await login(page, "owner");
  await signedIn(page);
  await go(page, "إدارة جازة HQ");
  const nav = page.getByRole("navigation", { name: "قائمة الإدارة" });
  await expect(page.getByRole("region", { name: /مشاكل مفتوحة/ })).toContainText(`الطابعة ما تشتغل ${id}`);
  const due = page.getByRole("region", { name: /تحتاج متابعتك/ }).getByRole("listitem").filter({ hasText: shop });
  await expect(due).toContainText("ما كمّل التجهيز: بدون فروع");
  await expect(due.getByRole("link", { name: "راسل" })).toHaveAttribute("href", /^https:\/\/wa\.me\/966500000000\?text=/);
  expect(await fits(page)).toBe(true);
  await nav.getByRole("link", { name: "الفريق" }).click();
  await page.getByRole("link", { name: "أضف موظفاً" }).click();
  await page.getByLabel("اسم الموظف").fill(`ريم ${id}`);
  await page.getByLabel("البريد").fill(agent);
  await page.getByLabel("كلمة المرور").fill(PASSWORD);
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("اختر صلاحية وحدة على الأقل")).toBeVisible();
  await page.getByLabel("مشاكل المشتركين والرد عليها").check();
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: `ريم ${id}` })).toContainText("مشاكل المشتركين");

  await nav.getByRole("link", { name: "المشتركون" }).click();
  await page.getByRole("link", { name: shop }).click();
  await page.getByRole("link", { name: "سجّل دفعة" }).click();
  await expect(page.getByRole("heading", { name: `دفعة من ${shop}` })).toBeVisible();
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("اكتب المبلغ بشكل صحيح")).toBeVisible();
  await page.getByLabel("المبلغ بالريال").fill("٩٩");
  await page.getByLabel("مدة الاشتراك").selectOption({ label: "3 شهور" });
  await page.getByRole("button", { name: "حفظ" }).click();
  const payments = page.getByRole("region", { name: "دفعات الاشتراك" });
  await expect(payments).toContainText("99 ر.س");
  await expect(page.getByText(/^مشترك حتى/)).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.getByLabel("ملاحظات خاصة لك").fill("يفضّل العصر");
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: shop })).toContainText("مشترك حتى");
  await s.goto("/home");
  await expect(s.getByText("آخر يوم:")).toHaveCount(0); // ما عاد في التجربة

  // موظف الدعم: يرد، وما يشوف الدخل ولا الفريق
  const a = await open();
  await login(a, agent);
  await expect(a).toHaveURL("/hq");
  await expect(a.getByRole("navigation", { name: "قائمة الإدارة" }).getByRole("link")).toHaveText(["اللوحة", "المشتركون", "المشاكل"]);
  await expect(a.getByRole("main")).not.toContainText("ر.س");
  for (const path of ["/hq/team", "/hq/log", "/hq/subscribers/new", `/hq/subscribers/${org}/payment`, "/home", "/sell"]) {
    await a.goto(path);
    await expect(a).toHaveURL("/hq");
  }
  await a.goto(`/hq/subscribers/${org}`);
  await expect(a.getByText(email)).toBeVisible();
  for (const hidden of ["مفعّل", "كلمة مرور جديدة للمالك", "ملاحظات خاصة لك", "آخر يوم في الاشتراك"]) await expect(a.getByLabel(hidden)).toHaveCount(0);
  await expect(a.getByText("99 ر.س")).toHaveCount(0);
  await a.goto("/hq/issues");
  expect(await fits(a)).toBe(true);
  await a.getByRole("link", { name: new RegExp(id) }).first().click();
  await a.getByLabel("ردك").fill("حدّث التطبيق وجرّب");
  await a.getByLabel("انحلّت المشكلة").check();
  await a.getByRole("button", { name: "حفظ" }).click();
  await expect(a.getByRole("listitem").filter({ hasText: shop })).toContainText("انحلّت");
  await s.goto("/support");
  await expect(s.getByRole("region", { name: "رسائلك" })).toContainText("حدّث التطبيق وجرّب");

  // إلغاء الدفعة، والسجل، وإيقاف الموظف
  await page.getByRole("link", { name: shop }).click();
  await payments.getByText("إلغاء", { exact: true }).click();
  await payments.getByRole("button", { name: "أكّد الإلغاء" }).click();
  await expect(payments).toContainText("ملغاة");
  await nav.getByRole("link", { name: "السجل" }).click();
  const log = page.getByRole("listitem");
  await expect(log.filter({ hasText: `${shop}: أغلق مشكلة` })).toContainText(`ريم ${id}`);
  await expect(log.filter({ hasText: `${shop}: سجّل دفعة 99.00 ريال` })).toHaveCount(1);
  expect(await fits(page)).toBe(true);
  await nav.getByRole("link", { name: "الفريق" }).click();
  await page.getByRole("link", { name: `ريم ${id}` }).click();
  await page.getByLabel("مفعّل").uncheck();
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: `ريم ${id}` })).toContainText("موقوف");
  await a.goto("/hq/issues");
  await expect(a).toHaveURL("/no-access");
});
