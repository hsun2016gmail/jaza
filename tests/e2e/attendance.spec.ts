import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, go, login, PASSWORD, signedIn } from "./helpers";

const SPOT = { latitude: 24.7136, longitude: 46.6753 };

test("الحضور: موقع الفرع من قوقل ماب، والموظف يسجّل داخله فقط، والمالك يصحح", async ({ page, browser }) => {
  test.setTimeout(90_000);
  await page.context().route(/google\.com/, (r) => r.fulfill({ contentType: "text/html", body: "خريطة" }));
  const id = randomUUID().slice(0, 8);
  const [email, staff] = [`at-${id}@example.com`, `st-${id}@example.com`];
  const user = (await api("/auth/v1/signup", { email, password: PASSWORD })).user.id as string;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: user, p_org: `كوفي ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  await api("/rest/v1/branches", { org_id: org, name: "الشمال" });
  await login(page, email);
  await signedIn(page);

  await go(page, "البصمة والحضور");
  await page.getByRole("main").getByRole("link", { name: "الشمال" }).click();
  const link = page.getByLabel("رابط الفرع من قوقل ماب");
  await link.fill("https://example.com/maps");
  await page.getByRole("button", { name: "اعرضه على الخريطة" }).click();
  await expect(page.getByText("ما لقينا الموقع في هذا الرابط")).toBeVisible();
  await link.fill("https://www.google.com/maps/place/X/@24.9,46.1,17z/data=!3d24.7136!4d46.6753");
  await page.getByRole("button", { name: "اعرضه على الخريطة" }).click();
  await expect(page.getByTitle("موقع الفرع على الخريطة")).toHaveAttribute("src", /1s24\.7136,46\.6753!/);
  expect(await fits(page)).toBe(true);
  await page.getByLabel("المسافة المسموحة").selectOption("150");
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page).toHaveURL(/\/manage\/branches$/);

  // موظف بدون أي شاشة غير الحضور
  await go(page, "الموظفون", "الفريق والصلاحيات");
  await page.getByRole("link", { name: "أضف مستخدماً" }).click();
  await page.getByLabel("اسم الموظف").fill("سامي");
  await page.getByLabel("الفرع").selectOption({ label: "الشمال" });
  await page.getByLabel("البريد").fill(staff);
  await page.getByLabel("كلمة المرور").fill(PASSWORD);
  await page.getByRole("button", { name: "حضور فقط" }).click();
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("حضور فقط، الشمال")).toBeVisible();
  await go(page, "البصمة والحضور");
  await page.getByRole("link", { name: /سامي.*ما حضر اليوم/ }).click();
  await page.getByLabel("بداية الدوام").fill("16:00");
  await page.getByRole("button", { name: "حفظ الدوام" }).click();
  await expect(page.getByText("اكتب بداية الدوام ونهايته")).toBeVisible();
  await page.getByLabel("نهاية الدوام").fill("00:00");
  await page.getByLabel("الجمعة").check();
  await page.getByRole("button", { name: "حفظ الدوام" }).click();
  await expect(page.getByText("الدوام المحدد")).toBeVisible();

  const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
  const phone = await context.newPage();
  await login(phone, staff);
  await expect(phone).toHaveURL(/\/attend$/);
  await expect(phone.getByText("دوامك من 4:00 م إلى 12:00 ص، الراحة: الجمعة")).toBeVisible();
  await phone.getByRole("button", { name: "سجّل حضوري" }).click();
  await expect(phone.getByText("الموقع مقفل")).toBeVisible();
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ ...SPOT, latitude: 24.72, accuracy: 10 });
  await phone.getByRole("button", { name: "سجّل حضوري" }).click();
  await expect(phone.getByText(/أنت بعيد عن الفرع 7\d\d\sمتر/)).toBeVisible();
  await context.setGeolocation({ ...SPOT, accuracy: 10 });
  await phone.getByRole("button", { name: "سجّل حضوري" }).click();
  await expect(phone.getByText("تم تسجيل حضورك")).toBeVisible();
  await expect(phone.getByText(/أنت في الدوام من/)).toBeVisible();
  expect(await fits(phone)).toBe(true);

  await go(page, "البصمة والحضور");
  await expect(page.getByText("في الدوام الآن: سامي")).toBeVisible();
  expect(await fits(page)).toBe(true);
  // يطلع ويرجع: الرجوع من الفرع فقط
  await phone.getByRole("button", { name: "طالع مؤقتاً" }).click();
  await expect(phone.getByText(/طالع مؤقتاً من/)).toBeVisible();
  await expect(phone.getByRole("button", { name: "سجّل انصرافي" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("في الدوام الآن: سامي (طالع مؤقتاً)")).toBeVisible();
  await context.setGeolocation({ ...SPOT, latitude: 24.72, accuracy: 10 });
  await phone.getByRole("button", { name: "رجعت" }).click();
  await expect(phone.getByText(/أنت بعيد عن الفرع/)).toBeVisible();
  await context.setGeolocation({ ...SPOT, accuracy: 10 });
  await phone.getByRole("button", { name: "رجعت" }).click();
  await expect(phone.getByText("تم تسجيل رجوعك")).toBeVisible();
  expect(await fits(phone)).toBe(true);
  await phone.getByRole("button", { name: "سجّل انصرافي" }).click();
  await expect(phone.getByText("تم تسجيل انصرافك")).toBeVisible();
  await expect(phone.getByText(/حضور .*، انصراف /)).toBeVisible();

  // تصحيح: يوم سابق ينضاف، والوقت القديم يبقى ظاهراً
  await page.getByRole("link", { name: /سامي/ }).click();
  await expect(page.getByRole("link", { name: "مكان الحضور على الخريطة" })).toHaveAttribute("href", /query=24\.7136,46\.6753$/);
  await expect(page.getByText(/الانصراف من داخل نطاق الفرع، يبعد 0/)).toBeVisible();
  await expect(page.getByText(/طلع .* وهو يبعد 0\sمتر، رجع /)).toBeVisible();
  await page.getByText("محاولات من خارج الفرع: 1").click();
  await expect(page.getByText(/حضور من بُعد 7\d\d\sمتر/)).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "أضف حضوراً ناقصاً" }).click();
  const yesterday = new Date(Date.now() - 26 * 3600_000).toISOString().slice(0, 10);
  await page.getByLabel("اليوم", { exact: true }).fill(yesterday);
  await page.getByLabel("الحضور", { exact: true }).fill("09:00");
  await page.getByLabel("الانصراف", { exact: true }).fill("17:30");
  await page.getByRole("button", { name: "حفظ التصحيح" }).click();
  await expect(page.getByText("اكتب السبب")).toBeVisible();
  await page.getByLabel("السبب").fill("نسي يسجّل");
  await page.getByRole("button", { name: "حفظ التصحيح" }).click();
  await expect(page.getByRole("button", { name: "أضف حضوراً ناقصاً" })).toBeVisible(); // انحفظ وانقفل النموذج
  await page.goto(page.url().split("?")[0] + `?month=${yesterday.slice(0, 7)}`);
  const item = page.getByRole("listitem").filter({ hasText: "حضور 9:00 ص، انصراف 5:30 م، 8 س و30 د" });
  await expect(item.getByText("أضافه ناصر. السبب: نسي يسجّل")).toBeVisible();
  await item.getByRole("button", { name: "صحّح الوقت" }).click();
  await item.getByLabel("السبب").fill("مكرر");
  expect(await fits(page)).toBe(true);
  await item.getByRole("button", { name: "احذف التسجيل" }).click();
  await expect(item).toHaveCount(0);

  // منشأة ثانية ما تفتح صفحة الموظف
  const stranger = await (await browser.newContext()).newPage();
  await login(stranger, "other");
  await signedIn(stranger);
  await stranger.goto(page.url());
  await expect(stranger.getByText("سامي")).toHaveCount(0);
});
