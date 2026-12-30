import { expect, test } from "@playwright/test";
import { fits, login, signedIn } from "./helpers";

test.use({ serviceWorkers: "allow", permissions: ["notifications"] });

test("إشعارات الإدارة: تفعيل وإيقاف، والمتصفح اللي ما يدعمها يشرح الحل", async ({ page, browser }) => {
  test.setTimeout(40_000);
  // خدمة Google ما تشتغل في الاختبار، فنقلّد اشتراك المتصفح
  await page.addInitScript(() => {
    const fake = {
      endpoint: `https://${location.port}.jaza-test.push.apple.com/${Math.random()}`,
      toJSON: () => ({ keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" } }),
      unsubscribe: async () => !(sessionStorage.removeItem("on"), false),
    };
    PushManager.prototype.getSubscription = async () => (sessionStorage.getItem("on") ? fake : null) as never;
    PushManager.prototype.subscribe = async (o) => {
      if ((o!.applicationServerKey as Uint8Array).length !== 65) throw new Error("key");
      sessionStorage.setItem("on", "1");
      return fake as never;
    };
    Notification.requestPermission = async () => "granted";
    Object.defineProperty(Notification, "permission", { get: () => "granted" });
  });
  await login(page, "owner");
  await signedIn(page);
  await page.goto("/hq");
  const card = page.getByRole("region", { name: "إشعارات الجوال" });
  await expect(card).toContainText("يسجّل مشترك جديد، أو تتسجل دفعة، أو تنفتح تذكرة");
  await card.getByRole("button", { name: "فعّل الإشعارات" }).click();
  const on = page.getByRole("region", { name: "الإشعارات شغالة في هذا الجهاز" });
  await expect(on).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.reload();
  await expect(on).toBeVisible();
  await on.getByRole("button", { name: "أوقفها" }).click();
  await expect(card.getByRole("button", { name: "فعّل الإشعارات" })).toBeVisible();

  const iphone = await (await browser.newContext({ viewport: { width: 360, height: 740 }, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari" })).newPage();
  await iphone.addInitScript(() => Reflect.deleteProperty(window, "PushManager"));
  await login(iphone, "owner");
  await signedIn(iphone);
  await iphone.goto("/hq");
  await expect(iphone.getByRole("region", { name: "إشعارات الجوال" })).toContainText("إضافة إلى الشاشة الرئيسية");
  expect(await fits(iphone)).toBe(true);
});
