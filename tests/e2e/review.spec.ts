import { expect, test, type Page } from "@playwright/test";
import { fits, login } from "./helpers";

// أرقام 15 يناير من tests/stack/start.mjs: فرع العليا 17:00 ثم 18:00 ثم 19:00 (ملغاة) ثم 01:30
const URL = "/report/review?day=2026-01-15";
const branch = (page: Page, name: string) => page.getByRole("region", { name });

async function enter(page: Page, name: string) {
  await login(page, name);
  await expect(page.getByRole("button", { name: "خروج" })).toBeVisible();
}

test("القائمة: الملغاة والفترات الفاضية بوقت الكاميرا، وعلامة راجعتها", async ({ page }, info) => {
  await enter(page, "owner");
  await page.goto("/report?day=2026-01-15");
  await page.getByRole("link", { name: "قائمة المراجعة (4)" }).click();
  const b = branch(page, "فرع العليا");
  await expect(b.getByRole("listitem")).toHaveCount(4);
  const canceled = b.getByRole("listitem").filter({ hasText: "إلغاء إيصال" });
  await expect(canceled).toContainText("ألغاها سالم: خطأ في المبلغ");
  await expect(canceled).toContainText("19:00:00");
  await expect(branch(page, "فرع النرجس")).toHaveCount(0); // عملية وحدة، ما فيها فترة
  expect(await fits(page)).toBe(true);

  await page.getByRole("link", { name: "90 د" }).click();
  await expect(b.getByRole("listitem")).toHaveCount(2);
  const gap = b.getByRole("listitem").filter({ hasText: "بدون عمليات" });
  await expect(gap).toContainText("6 س و30 د");
  await expect(gap).toContainText("01:30:00");

  // المقاسان يشتغلون على نفس العملية، فالتعليم في واحد منهم
  if (info.project.name !== "phone") return;
  await canceled.getByLabel("ملاحظة").fill("شفت التصوير");
  await canceled.getByRole("button", { name: "راجعتها" }).click();
  await expect(canceled).toContainText("راجعتها: شفت التصوير");
  await expect(page.getByRole("status").filter({ hasText: "باقي" })).toContainText("باقي للمراجعة: 1 من 2");
  await page.reload();
  await expect(canceled).toContainText("راجعتها: شفت التصوير");
  await canceled.getByRole("button", { name: "تراجع" }).click();
  await expect(canceled.getByRole("button", { name: "راجعتها" })).toBeVisible();
});

test("اسم الكاميرا وفرق ساعتها يظهرون في الإيصال، والكاشير ما يشوف المراجعة", async ({ page, browser }, info) => {
  const theirs = await (await browser.newContext()).newPage();
  await enter(theirs, "cashier1");
  await theirs.goto("/report?day=2026-01-15");
  await expect(theirs.getByRole("region", { name: "فرع العليا" })).toBeVisible();
  await expect(theirs.getByRole("link", { name: /قائمة المراجعة/ })).toHaveCount(0);
  await theirs.goto(URL);
  await expect(theirs).toHaveURL("/sell");
  if (info.project.name !== "phone") return; // فرع واحد مشترك، فتغييره في مقاس واحد

  await enter(page, "other");
  await page.goto("/manage/branches");
  await page.getByRole("listitem").filter({ has: page.getByText("فرعهم", { exact: true }) }).getByRole("link").click();
  await page.getByLabel("اسم الكاميرا").fill("كاميرا 2");
  await page.getByLabel("ساعة الكاميرا").selectOption("behind");
  await page.getByLabel("الفرق بالدقائق").fill("");
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("اكتب فرق ساعة الكاميرا")).toBeVisible();
  await page.getByLabel("الفرق بالدقائق").fill("٣");
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page).toHaveURL("/manage/branches");
  await page.goto("/report/review?day=2026-01-20"); // 1234 عملية في نفس اللحظة
  await expect(page.getByText("ما فيه شيء يحتاج مراجعة")).toBeVisible();
  await page.goto("/receipts");
  await page.getByRole("listitem").filter({ hasText: "فرعهم" }).first().getByRole("link").click();
  await expect(page.getByRole("region", { name: "وقت الكاميرا" })).toContainText("كاميرا 2");
});
