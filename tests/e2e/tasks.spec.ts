import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, go, login, PASSWORD, signedIn } from "./helpers";

async function shop() {
  const id = randomUUID().slice(0, 8);
  const user = async (e: string) => (await api("/auth/v1/signup", { email: e, password: PASSWORD })).user.id as string;
  const [owner, staff] = [`to-${id}@example.com`, `ts-${id}@example.com`];
  const org = (await api("/rest/v1/rpc/finish_signup", { p_user_id: await user(owner), p_org: `محل ${id}`, p_owner: "ناصر", p_phone: "966500000075" })) as string;
  const branches = await api("/rest/v1/branches", [{ org_id: org, name: "الشمال" }, { org_id: org, name: "الجنوب" }]);
  await api("/rest/v1/profiles", { user_id: await user(staff), org_id: org, role: "cashier", branch_id: branches[0].id, name: "سعد" });
  return { owner, staff };
}
const DAY = 86_400_000;
const day = (n: number) => new Date(Date.now() - 5 * 3600e3 + 3 * 3600e3 + n * DAY).toISOString().slice(0, 10);

test("المهام: المالك يرسل، والموظف يشوف مهامه ويعلّم أنها تمت", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const { owner, staff } = await shop();
  await login(page, owner);
  await signedIn(page);
  await go(page, "المهام والتذكيرات", "المهام");
  for (const [title, who, due] of [["نظّف المكينة", "سعد، الشمال", day(0)], ["رتّب المستودع", "فريق الجنوب", ""]]) {
    await page.getByRole("link", { name: "أضف مهمة" }).click();
    await page.getByRole("button", { name: "حفظ" }).click();
    await expect(page.getByText("اكتب المهمة")).toBeVisible();
    await page.getByLabel("المهمة").fill(title);
    await page.getByLabel("لمين").selectOption({ label: who });
    await page.getByLabel("آخر موعد").fill(due);
    expect(await fits(page)).toBe(true);
    await page.getByRole("button", { name: "حفظ" }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }
  const s = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await login(s, staff);
  await signedIn(s);
  await s.getByRole("link", { name: "المهام" }).filter({ visible: true }).click();
  await expect(s.getByRole("heading", { name: "نظّف المكينة" })).toBeVisible();
  await expect(s.getByRole("heading", { name: "رتّب المستودع" })).toHaveCount(0); // فرع ثاني
  await expect(s.getByRole("button", { name: "ألغِها" })).toHaveCount(0);
  expect(await fits(s)).toBe(true);
  await s.getByRole("button", { name: "تمت" }).click();
  await expect(s.getByText("ما عليك مهام الآن.")).toBeVisible();
  for (const path of ["/tasks/new", "/reminders", "/ai/log", "/debts"]) {
    await s.goto(path);
    await expect(s).toHaveURL("/sell");
  }
  await page.reload();
  await page.getByText("تمت في آخر 7 أيام: 1").click();
  await expect(page.getByRole("listitem").filter({ hasText: "نظّف المكينة" })).toContainText("سعد");
  await page.getByRole("button", { name: "رجّعها" }).click();
  await expect(page.getByRole("heading", { name: "نظّف المكينة" })).toBeVisible();
  await page.getByRole("listitem").filter({ hasText: "رتّب المستودع" }).getByRole("button", { name: "ألغِها" }).click();
  await expect(page.getByRole("heading", { name: "رتّب المستودع" })).toHaveCount(0);
  await go(page, "المهام والتذكيرات", "سجل العمليات");
  await expect(page.getByText("سعد أنجز مهمة: نظّف المكينة")).toBeVisible();
  await expect(page.getByText("ناصر ألغى مهمة: رتّب المستودع")).toBeVisible();
  expect(await fits(page)).toBe(true);
});

test("ديون العملاء: دين وسداد وإلغاء، والكاشير بعد ما يسمح له المالك", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const { owner, staff } = await shop();
  const save = () => page.getByRole("button", { name: "حفظ" }).click();
  await login(page, owner);
  await signedIn(page);
  await go(page, "ديون العملاء");
  await page.getByRole("link", { name: "عميل جديد" }).click();
  await page.getByLabel("اسم العميل").fill("أبو فهد");
  await page.getByLabel("الجوال").fill("123");
  await page.getByLabel("الفرع").selectOption({ label: "الشمال" });
  await page.getByLabel("المبلغ بالريال").fill("150");
  await page.getByLabel("التاريخ").fill(day(-3));
  await page.getByLabel("موعد السداد").fill(day(-1));
  await save();
  await expect(page.getByText("رقم الجوال غير صحيح")).toBeVisible();
  await page.getByLabel("الجوال").fill("0500000076");
  expect(await fits(page)).toBe(true);
  await save();
  const row = page.getByRole("listitem").filter({ hasText: "أبو فهد" });
  await expect(row).toContainText(/متأخر 150\sر\.س/);
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "اسمح للكاشير" }).click();
  await expect(page.getByText("الكاشير يقدر يسجّل الديون")).toBeVisible();

  // يظهر في JAZA AI
  await page.goto("/ai?q=debts");
  await expect(page.getByRole("region", { name: "ديون العملاء" })).toContainText(/أبو فهد150\sر\.س/);
  await expect(page.getByRole("heading", { name: /ديون فات موعدها: 150/ })).toBeVisible();

  const s = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await login(s, staff);
  await signedIn(s);
  await s.getByRole("link", { name: "الديون" }).click();
  await s.getByRole("link", { name: /أبو فهد/ }).click();
  await expect(s.getByRole("button", { name: "إلغاء" })).toHaveCount(0); // سجّله المالك
  await s.getByRole("link", { name: "سجّل سداداً" }).click();
  await expect(s.getByLabel("المبلغ بالريال")).toHaveValue("150");
  await expect(s.getByLabel("التاريخ")).toHaveCount(0);
  await s.getByLabel("المبلغ بالريال").fill("151");
  await s.getByRole("button", { name: "حفظ" }).click();
  await expect(s.getByText("المبلغ أكثر من الباقي")).toBeVisible();
  await s.getByLabel("المبلغ بالريال").fill("50.5");
  await s.getByRole("button", { name: "حفظ" }).click();
  await expect(s.getByText(/^99\.50\sر\.س$/)).toBeVisible();
  expect(await fits(s)).toBe(true);
  await s.getByRole("button", { name: "إلغاء" }).click();
  await s.getByLabel("السبب").fill("سجّلته بالغلط");
  await s.getByRole("button", { name: "أكد الإلغاء" }).click();
  await expect(s.getByText("ملغي: سجّلته بالغلط (سعد)")).toBeVisible();

  await go(page, "ديون العملاء");
  await row.getByRole("link").click();
  await expect(page.getByRole("link", { name: "ذكّره بالواتساب" })).toHaveAttribute("href", /wa\.me\/966500000076\?text=.*150/);
  await page.getByRole("link", { name: "سجّل سداداً" }).click();
  await save();
  await expect(page.getByRole("link", { name: "سجّل سداداً" })).toHaveCount(0);
  await page.getByRole("link", { name: "عدّل بياناته" }).click();
  await page.getByLabel("اسم العميل").fill("فهد");
  await save();
  await page.getByRole("link", { name: "ديون العملاء" }).filter({ visible: true }).last().click();
  await expect(page.getByRole("listitem").filter({ hasText: "فهد" }).filter({ hasText: "مسدد" })).toBeVisible();
});

test("التذكير يحين وقته ويظهر، والمتكرر ينتظر موعده الجاي", async ({ page, request }) => {
  test.setTimeout(100_000);
  const { owner } = await shop();
  await login(page, owner);
  await signedIn(page);
  await go(page, "المهام والتذكيرات", "التذكيرات");
  const at = new Date(Math.floor(Date.now() / 60_000 + 1) * 60_000 + (Date.now() % 60_000 > 45_000 ? 60_000 : 0));
  const local = new Date(at.getTime() + 3 * 3600e3).toISOString();
  const add = async (text: string, date: string, time: string, repeat: string) => {
    await page.getByRole("link", { name: "أضف تذكيراً" }).click();
    await page.getByLabel("ذكّرني بـ").fill(text);
    await page.getByLabel("اليوم").fill(date);
    await page.getByLabel("الوقت").fill(time);
    await page.getByLabel("التكرار").selectOption({ label: repeat });
    await page.getByRole("button", { name: "حفظ" }).click();
  };
  await add("ادفع الإيجار", "2026-01-01", "09:00", "كل شهر");
  await expect(page.getByText("الوقت فات")).toBeVisible();
  await page.getByLabel("اليوم").fill(local.slice(0, 10));
  await page.getByLabel("الوقت").fill(local.slice(11, 16));
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByRole("region", { name: "الجاية" })).toContainText("كل شهر");
  await expect(page.getByText("إشعار الجوال وقت التذكير غير مفعّل")).toBeVisible(); // ما فيه pg_cron محلياً
  await page.waitForTimeout(Math.max(0, at.getTime() - Date.now()) + 1000);
  expect((await request.post("/remind")).status()).toBe(204);
  await page.goto("/ai");
  await page.getByRole("link", { name: /تذكيرات حان وقتها: 1/ }).click();
  const due = page.getByRole("region", { name: "حان وقتها" });
  await expect(due).toContainText("ادفع الإيجار");
  expect(await fits(page)).toBe(true);
  await due.getByRole("button", { name: "تم" }).click();
  await expect(due).toHaveCount(0);
  await expect(page.getByRole("region", { name: "الجاية" })).toContainText("ادفع الإيجار");
  await page.getByRole("button", { name: "أوقفه" }).click();
  await expect(page.getByText("ما عندك تذكيرات")).toBeVisible();
});
