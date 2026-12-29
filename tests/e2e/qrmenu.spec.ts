import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, go, login, PASSWORD, signedIn } from "./helpers";

test("المنيو: تفعيل وباركود، والعميل يشوف الأسعار والأنواع بدون دخول، ويختفي بعد الإيقاف", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const id = randomUUID().slice(0, 8);
  const email = `mn-${id}@example.com`;
  const user = (await api("/auth/v1/signup", { email, password: PASSWORD })).user.id as string;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: user, p_org: `كوفي ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  await api(`/rest/v1/organizations?id=eq.${org}`, { activity: "cafe", contact_phone: "920001234" }, "PATCH");
  await api("/rest/v1/branches", { org_id: org, name: "الشمال" });
  await api("/rest/v1/services", { org_id: org, name: "لاتيه", price: 1500, category: "قهوة", sizes: [{ name: "وسط", price: 0 }, { name: "كبير", price: 300 }], extras: [{ name: "شوفان", price: 200 }] });
  await api("/rest/v1/services", { org_id: org, name: "كوكيز", price: 900, category: "حلا" });
  const save = () => page.getByRole("button", { name: "حفظ" }).click();

  await login(page, email);
  await signedIn(page);
  await go(page, "المنتجات");
  await page.getByRole("link", { name: /كوكيز/ }).click();
  await page.getByLabel("الوصف (اختياري)").fill("بالشوكولاتة");
  await page.locator("input[type=file]").setInputFiles("app/apple-icon.png");
  await expect(page.getByRole("img", { name: "الصورة الجديدة" })).toBeVisible();
  await save();
  await expect(page).toHaveURL("/manage/services");
  await go(page, "المنيو");
  await expect(page.getByRole("link", { name: "افتح المنيو" })).toHaveCount(0);
  await page.getByLabel("تفعيل المنيو").check();
  await save();
  const link = (await page.getByRole("link", { name: "افتح المنيو" }).getAttribute("href"))!;
  expect(await fits(page)).toBe(true);
  await page.getByRole("link", { name: "الباركود للطباعة" }).click();
  await expect(page.getByRole("img", { name: "باركود المنيو" })).toBeVisible();
  expect(await fits(page)).toBe(true);

  const guest = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await guest.goto(link);
  await expect(guest.getByRole("heading", { name: `كوفي ${id}` })).toBeVisible();
  await expect(guest.getByRole("navigation", { name: "التصنيفات" }).getByRole("link")).toHaveText(["حلا", "قهوة"]);
  const coffee = guest.getByRole("region", { name: "قهوة" });
  for (const t of ["وسط15 ر.س", "كبير18 ر.س", "شوفان +2 ر.س"]) await expect(coffee).toContainText(t);
  await expect(guest.getByRole("region", { name: "حلا" })).toContainText("كوكيز9 ر.سبالشوكولاتة");
  await expect(guest.getByRole("region", { name: "حلا" }).locator("img")).toBeVisible();
  await expect(guest.getByRole("link", { name: "920001234" })).toBeVisible();
  expect(await fits(guest)).toBe(true);

  await go(page, "المنيو");
  await page.getByLabel("تفعيل المنيو").uncheck();
  await save();
  await expect(page.getByRole("link", { name: "افتح المنيو" })).toHaveCount(0);
  await guest.reload();
  await expect(guest.getByText("المنيو غير متاح حالياً")).toBeVisible();
});
