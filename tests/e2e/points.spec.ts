import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, login, PASSWORD, signedIn } from "./helpers";

test("الولاء بالنقاط: إعداد ومكافآت، وكسب واستبدال من الكاشير، وإلغاء، وتعديل المالك", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const id = randomUUID().slice(0, 8);
  const [email, till] = [`po-${id}@example.com`, `pc-${id}@example.com`];
  const user = async (e: string) => (await api("/auth/v1/signup", { email: e, password: PASSWORD })).user.id as string;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: await user(email), p_org: `كوفي ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  await api(`/rest/v1/organizations?id=eq.${org}`, { activity: "cafe", sell_without_worker: true }, "PATCH");
  const [branch] = await api("/rest/v1/branches", { org_id: org, name: "الفرع" });
  await api("/rest/v1/services", { org_id: org, name: "لاتيه", price: 4500 });
  await api("/rest/v1/profiles", { user_id: await user(till), org_id: org, role: "cashier", branch_id: branch.id, name: "زياد" });
  const save = () => page.getByRole("button", { name: "حفظ" }).click();
  const phoneView = async () => (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();

  await login(page, email);
  await signedIn(page);
  await page.goto("/manage/loyalty");
  await expect(page.getByRole("radio", { name: /متوقف/ })).toBeChecked();
  await page.getByRole("radio", { name: /نقاط/ }).check();
  await page.getByLabel("كل كم ريال = نقطة؟").fill("0");
  await save();
  await expect(page.getByText("اكتب كم ريال للنقطة")).toBeVisible();
  await page.getByLabel("كل كم ريال = نقطة؟").fill("١٠");
  await page.getByLabel("متى تنتهي النقاط؟").selectOption({ label: "6 شهور" });
  expect(await fits(page)).toBe(true);
  await save();
  await expect(page.getByText("انحفظ نظام الولاء")).toBeVisible();
  await page.getByRole("link", { name: /أضف مكافأة عشان/ }).click();
  for (const [name, points, value] of [["كوكيز مجاني", "4", "15"], ["قهوة مجانية", "20", "50"]]) {
    await page.getByRole("link", { name: "أضف مكافأة", exact: true }).click();
    await page.getByLabel("اسم المكافأة").fill(name);
    await page.getByLabel("كم نقطة تحتاج؟").fill("1.5");
    await page.getByLabel("قيمتها بالريال").fill(value);
    await save();
    await expect(page.getByText("اكتب كم نقطة تحتاج")).toBeVisible();
    await page.getByLabel("كم نقطة تحتاج؟").fill(points);
    await save();
    await expect(page.getByRole("listitem").filter({ hasText: name })).toContainText(`${points} ${points === "4" ? "نقاط" : "نقطة"}`);
  }
  expect(await fits(page)).toBe(true);

  // الكاشير: كسب ثم استبدال
  const cashier = await phoneView();
  await login(cashier, till);
  await signedIn(cashier);
  const receipt = cashier.getByRole("article");
  const phone = cashier.getByLabel("جوال العميل", { exact: true });
  const sell = async () => {
    await cashier.goto("/sell");
    await cashier.getByRole("button", { name: /^لاتيه/ }).click();
    await cashier.getByText("كاش", { exact: true }).click();
    await phone.fill("0501234567");
  };
  const finish = () => cashier.getByRole("button", { name: "إتمام البيع" }).click();
  await sell();
  await cashier.getByLabel("اسم العميل (اختياري)").fill("فهد");
  await finish();
  await expect(receipt).toContainText("كسبت 4 نقاط. رصيد نقاطك: 4 نقاط. عندك مكافأة جاهزة");
  const sent = decodeURIComponent((await cashier.getByRole("link", { name: "إرسال بالواتساب" }).getAttribute("href"))!);
  const card = /http\S+\/c\/[0-9a-f-]{36}/.exec(sent)![0].replace(/^https?:\/\/[^/]+/, "");
  await sell();
  await expect(cashier.getByText("باقي 16 نقطة على قهوة مجانية")).toBeVisible();
  await expect(cashier.getByRole("button", { name: /^قهوة مجانية/ })).toHaveCount(0);
  await cashier.getByRole("button", { name: /كوكيز مجاني/ }).click();
  await expect(cashier.getByLabel("الإجمالي", { exact: true })).toHaveText("30 ر.س");
  expect(await fits(cashier)).toBe(true);
  await finish();
  await expect(receipt).toContainText("مكافأة الولاء15 ر.س");
  await expect(receipt).toContainText("كسبت 3 نقاط. رصيد نقاطك: 3 نقاط، وباقي نقطة واحدة على كوكيز مجاني");

  // بطاقة العميل بدون دخول
  const guest = await phoneView();
  await guest.goto(card);
  const shown = guest.getByRole("article");
  for (const t of ["3 نقاط", "كل 10 ر.س عليها نقطة", "صالحة حتى", "متبقي على كوكيز مجانينقطة واحدة", "فهد"]) await expect(shown).toContainText(t);
  await expect(guest.getByText("966501234567")).toHaveCount(0);
  expect(await fits(guest)).toBe(true);

  // إلغاء عملية الاستبدال يرجّع النقاط
  await cashier.getByRole("button", { name: "إلغاء العملية" }).click();
  await cashier.getByLabel("سبب الإلغاء").fill("خطأ في الطلب");
  await cashier.getByRole("button", { name: "تأكيد الإلغاء" }).click();
  await expect(cashier.getByText(/ملغاة/).first()).toBeVisible();
  await guest.reload();
  await expect(shown).toContainText("4 نقاط");

  // تصميم البطاقة: معاينة قبل الحفظ، ثم تظهر للعميل
  await page.goto("/manage/loyalty");
  await page.getByRole("link", { name: /تصميم البطاقة/ }).click();
  const preview = page.getByRole("region", { name: "معاينة البطاقة" }).getByRole("article");
  await page.getByRole("button", { name: "أخضر" }).click();
  await expect(preview).toHaveCSS("background-color", "rgb(44, 74, 73)");
  await page.getByRole("button", { name: "وردي" }).click();
  await expect(preview).toHaveCSS("color", "rgb(0, 0, 0)"); // الكتابة تتغيّر مع اللون الفاتح
  await page.getByLabel("لون البطاقة").fill("#2c4a49");
  expect(await fits(page)).toBe(true);
  await save();
  await expect(page.getByText("انحفظ نظام الولاء")).toBeVisible();
  await guest.reload();
  await expect(shown).toHaveCSS("background-color", "rgb(44, 74, 73)");

  // المالك يعدّل الرصيد بسبب، ويشوف السجل
  await page.goto("/manage/loyalty");
  await page.getByRole("link", { name: "سجله" }).click();
  await page.getByLabel("العملية").selectOption({ label: "خصم نقاط" });
  await page.getByLabel("عدد النقاط").fill("9");
  await page.getByLabel("السبب").fill("تصحيح");
  await save();
  await expect(page.getByText("رصيده أقل من هذا العدد")).toBeVisible();
  await page.getByLabel("العملية").selectOption({ label: "إضافة نقاط" });
  await page.getByLabel("السبب").fill("تعويض عن تأخير");
  await save();
  await expect(page.getByText("انحفظ تعديل الرصيد")).toBeVisible();
  await expect(page.getByText("13 نقطة", { exact: true })).toBeVisible();
  const history = page.getByRole("region", { name: "السجل" }).getByRole("listitem");
  await expect(history).toHaveCount(3);
  await expect(history.first()).toContainText("تعويض عن تأخير");
  await expect(history.nth(1)).toContainText("ملغاة، ما تنحسب");
  await expect(history.nth(2)).toContainText("زياد");
  expect(await fits(page)).toBe(true);
  await cashier.goto(page.url().replace(/^https?:\/\/[^/]+/, ""));
  await expect(cashier).toHaveURL("/sell");
});
