import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, login, PASSWORD } from "./helpers";

test("شعار المحل وبياناته على الإيصال، والعميل يفتح نسخته من الباركود", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const id = randomUUID().slice(0, 8);
  const email = `sh-${id}@example.com`;
  const user = (await api("/auth/v1/signup", { email, password: PASSWORD })).user.id as string;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: user, p_org: `محل ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  const [branch] = await api("/rest/v1/branches", { org_id: org, name: "الشمال" });
  await api("/rest/v1/barbers", { org_id: org, branch_id: branch.id, name: "خالد" });
  await api("/rest/v1/services", { org_id: org, name: "قص", price: 4000 });

  await login(page, email);
  await expect(page.getByText("ناصر، المالك")).toBeVisible();
  await page.goto("/manage/shop");
  const save = () => page.getByRole("button", { name: "حفظ" }).click();
  await page.getByLabel("رقم السجل التجاري").fill("١٢٣");
  await page.locator("input[type=file]").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("مو صورة") });
  await expect(page.getByText("ما قدرنا نقرأ هذه الصورة")).toBeVisible();
  await page.locator("input[type=file]").setInputFiles("app/apple-icon.png");
  await expect(page.getByRole("img", { name: "الشعار الجديد" })).toBeVisible();
  await save();
  await expect(page.getByText("رقم السجل التجاري 10 أرقام")).toBeVisible();
  await page.getByLabel("رقم السجل التجاري").fill("١٠١٠١٢٣٤٥٦");
  await page.getByLabel("رقم التواصل").fill("050 123 4567");
  await page.getByLabel("رقم ثاني").fill("920001234");
  await page.getByLabel("العنوان").fill("الرياض، حي النخيل");
  await page.getByLabel("عبارة آخر الإيصال").fill("شكراً لزيارتكم");
  await save();
  await expect(page.getByText("انحفظت بيانات المحل")).toBeVisible();
  await expect(page.getByLabel("رقم التواصل")).toHaveValue("0501234567");
  expect(await fits(page)).toBe(true);

  await page.goto("/sell");
  await page.getByRole("button", { name: /^قص/ }).click();
  await page.getByText("خالد", { exact: true }).click();
  await page.getByText("كاش", { exact: true }).click();
  await page.getByRole("button", { name: "إتمام البيع" }).click();
  const paper = page.getByRole("article");
  const details = ["السجل التجاري: 1010123456", "0501234567، 920001234", "الرياض، حي النخيل", "شكراً لزيارتكم", "هذا إيصال وليس فاتورة ضريبية"];
  for (const t of details) await expect(paper).toContainText(t);
  await expect(paper).toContainText("الكاشيرناصر");
  await expect(page.getByRole("img", { name: "باركود الإيصال" })).toBeVisible();
  const logo = (await paper.locator("img").getAttribute("src"))!;
  expect(await fits(page)).toBe(true);

  const guest = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  const sale = /receipts\/([0-9a-f-]{36})/.exec(page.url())![1];
  await guest.goto(`/r/${sale}`);
  for (const t of [...details, "الإجمالي40 ر.س"]) await expect(guest.getByRole("article")).toContainText(t);
  await expect(guest.getByText("الكاشير")).toHaveCount(0);
  const image = await guest.request.get(logo);
  expect([image.status(), image.headers()["content-type"]]).toEqual([200, "image/png"]);
  expect(await fits(guest)).toBe(true);
  expect((await guest.goto(`/r/${randomUUID()}`))!.status()).toBe(404);
  expect((await guest.request.get(`/logo/${randomUUID()}`)).status()).toBe(404);
  await guest.goto(`/receipts/${sale}`);
  await expect(guest).toHaveURL("/login");

  await page.goto("/manage/shop");
  await page.getByRole("button", { name: "شيل الشعار" }).click();
  await save();
  await expect(page.getByText("انحفظت بيانات المحل")).toBeVisible();
  await expect(page.getByText("بدون شعار")).toBeVisible();
});
