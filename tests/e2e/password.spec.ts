import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { api, fits, login, PASSWORD, signedIn } from "./helpers";

const NEW = "jaza-new-22";

async function shop(prefix: string) {
  const id = randomUUID().slice(0, 8);
  const email = `${prefix}-${id}@example.com`;
  const user = (await api("/auth/v1/signup", { email, password: PASSWORD })).user.id as string;
  await api("/rest/v1/rpc/finish_signup", { p_user_id: user, p_org: `محل ${id}`, p_owner: "سارة", p_phone: "966500000073" });
  return { email, name: `محل ${id}` };
}
/** كل اختبار من جهاز مختلف، عشان حد المحاولات */
const visitor = (browser: Browser) => browser.newPage({ extraHTTPHeaders: { "x-nf-client-connection-ip": randomUUID() } });

async function ask(page: Page, email: string) {
  await page.goto("/login");
  await page.getByRole("link", { name: "نسيت كلمة المرور؟" }).click();
  await page.getByLabel("بريدك").fill(email);
  await page.getByRole("button", { name: "أرسل الطلب" }).click();
  await expect(page.getByRole("heading", { name: "وصل طلبك" })).toBeVisible();
}
async function choose(page: Page, first: string, second = first) {
  await page.getByLabel("كلمة المرور الجديدة").fill(first);
  await page.getByLabel("اكتبها مرة ثانية").fill(second);
  await page.getByRole("button", { name: "احفظ وادخل" }).click();
}

test("نسيت كلمة المرور بالبريد: رابط مرة وحدة، والقديمة ما تدخل", async ({ page, browser }) => {
  test.setTimeout(45_000);
  const { email } = await shop("pw");
  await login(page, email);
  await signedIn(page);
  const other = await visitor(browser);
  await ask(other, "nobody@example.com"); // نفس الرد لبريد غير مسجّل
  await ask(other, email);
  const mails = async () => ((await (await fetch("http://localhost:54321/emails")).json()) as { to: string[]; text: string }[]).filter((m) => m.to[0] === email);
  await expect.poll(async () => (await mails()).length).toBe(1);
  const link = (await mails())[0].text.match(/http:\/\/localhost:3100\/reset\?token=\S+/)![0];

  await other.goto(link);
  expect(await fits(other)).toBe(true);
  await choose(other, "123", "123");
  await expect(other.getByText("كلمة المرور لازم 8 أحرف أو أكثر")).toBeVisible();
  await choose(other, NEW, "jaza-new-23");
  await expect(other.getByText("الكلمتان مو نفس الشي")).toBeVisible();
  await choose(other, NEW); // الأخطاء قبلها ما استهلكت الرابط
  await signedIn(other);

  await page.context().clearCookies();
  await page.goto(link);
  await choose(page, "jaza-third-33");
  await expect(page.getByText("هذا الرابط انتهى أو انستخدم")).toBeVisible();
  await login(page, email);
  await expect(page.getByText("البريد أو كلمة المرور غير صحيحة")).toBeVisible();
  await login(page, email, NEW);
  await signedIn(page);
  await page.context().clearCookies();
  await page.goto("/reset");
  await expect(page.getByText("الرابط ناقص")).toBeVisible();
  await other.close();
});

test("بدون بريد: الطلب يوصل لمالك النظام ويرسل الرابط بالواتساب", async ({ page, browser }) => {
  test.setTimeout(45_000);
  const { email, name } = await shop("nomail");
  const other = await visitor(browser);
  await ask(other, email);
  await login(page, "owner");
  await signedIn(page);
  const row = page.getByRole("region", { name: /نسوا كلمة المرور/ }).getByRole("listitem").filter({ hasText: name });
  await expect(async () => {
    await page.goto("/hq");
    await expect(row).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await row.getByRole("button", { name: "جهّز الرابط" }).click();
  const href = await row.getByRole("link", { name: "أرسله واتساب" }).getAttribute("href");
  expect(await fits(page)).toBe(true);
  expect(href).toContain("https://wa.me/966500000073?text=");
  const link = new URL(href!).searchParams.get("text")!.match(/http\S+\/reset\?token=\S+/)![0];
  await other.goto(link);
  await choose(other, NEW);
  await signedIn(other);
  await page.reload();
  await expect(page.getByRole("heading", { name: /أهلاً/ })).toBeVisible();
  await expect(row).toHaveCount(0);
  await other.close();
});
