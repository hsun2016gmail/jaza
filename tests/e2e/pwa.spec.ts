import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test.use({ serviceWorkers: "allow" });

test("ملفات التثبيت مفتوحة قبل الدخول وأيقوناتها سليمة", async ({ page, request }) => {
  await page.goto("/login");
  const link = await page.locator('link[rel="manifest"]').getAttribute("href");
  const response = await request.get(link!, { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ display: "standalone", start_url: "/sell", dir: "rtl", short_name: "جازة" });
  const icons: string[] = manifest.icons.map((i: { src: string }) => i.src);
  icons.push((await page.locator('link[rel="apple-touch-icon"]').getAttribute("href"))!);
  for (const src of icons) {
    const icon = await request.get(src, { maxRedirects: 0 });
    expect(icon.status(), src).toBe(200);
    expect(icon.headers()["content-type"]).toBe("image/png");
  }
  expect((await request.get("/login")).headers()["x-frame-options"]).toBe("DENY");
});

test("بدون إنترنت تظهر صفحة عربية، ويرجع النظام مع رجوعه، وما ينحفظ شيء من البيانات", async ({ page, context }) => {
  await login(page, "cashier1");
  await expect(page.getByRole("heading", { name: /عملية جديدة/ })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((done) => navigator.serviceWorker.addEventListener("controllerchange", done, { once: true }));
  });
  await page.goto("/report");
  await page.goto("/receipts");

  await context.setOffline(true);
  await page.goto("/report");
  await expect(page.getByRole("heading", { name: "ما فيه إنترنت" })).toBeVisible();
  const saved = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys())
      for (const r of await (await caches.open(name)).keys()) urls.push(new URL(r.url).pathname);
    return urls;
  });
  expect(saved).toEqual(["/offline.html"]);

  await context.setOffline(false);
  await page.getByRole("button", { name: "حاول مرة ثانية" }).click();
  await expect(page.getByRole("heading", { name: "التقرير اليومي" })).toBeVisible();
});
