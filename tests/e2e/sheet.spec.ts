import { createHmac, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, fits, login, PASSWORD, signedIn } from "./helpers";

test("مبيعات اليوم بالمسح الضوئي: صورة تعبّي المبالغ وتقارنها بكشف الجهاز، وتنحفظ وتنلغي مرة وحدة", async ({ page }) => {
  test.setTimeout(45_000);
  const id = randomUUID().slice(0, 8);
  const email = `sheet-${id}@example.com`;
  const user = (await api("/auth/v1/signup", { email, password: PASSWORD })).user.id as string;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: user, p_org: `صالون ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  const [branch] = await api("/rest/v1/branches", { org_id: org, name: "الضاحية" });
  await api("/rest/v1/barbers", { org_id: org, branch_id: branch.id, name: "عامر" });
  await api("/rest/v1/services", { org_id: org, name: "قص", price: 1500 });
  await login(page, email);
  await signedIn(page);

  // مقفلة لغير منشأة صاحب النظام
  await page.goto("/sell/sheet");
  await expect(page).toHaveURL("/sell");
  await expect(page.getByRole("link", { name: "مبيعات اليوم" })).toHaveCount(0);
  await api(`/rest/v1/organizations?id=eq.${org}`, { sheet_on: true }, "PATCH");
  await page.reload();
  await page.getByRole("link", { name: "مبيعات اليوم" }).click();

  await page.locator("input[type=file]").setInputFiles("app/icon.png");
  const card = page.getByLabel("شبكة", { exact: true });
  await expect(card).toHaveValue("10 15 15 55 25 15 40 25 30");
  await expect(page.getByLabel("كاش", { exact: true })).toHaveValue("15");
  await expect(page.getByText(/كشف الجهاز 230\sر\.س، عمليات 9: مطابق للشبكة/)).toBeVisible();
  await expect(page.getByText(/المكتوب في الورقة 245\sر\.س: مطابق للإجمالي/)).toBeVisible();
  await expect(page.getByText("ما تأكدنا من: 55")).toBeVisible();
  expect(await fits(page)).toBe(true);
  await card.fill("١٠ ١٥ خمسة");
  await expect(page.getByText("«خمسة» مو مبلغ")).toBeVisible();
  await card.fill("١٠ ١٥");
  await expect(page.getByText(/والشبكة هنا 25\sر\.س، عمليات 2/)).toBeVisible();
  await card.fill("10 15 15 55 25 15 40 25 30");
  await page.getByRole("button", { name: /احفظ 245\sر\.س/ }).click();
  await expect(page.getByText(/انحفظت مبيعات عامر: 245\sر\.س/)).toBeVisible();
  await expect(card).toHaveCount(0); // تبدأ من جديد بزر المسح

  // تدخل التقرير بعددها، ونفسها ما تتكرر
  await page.goto("/report");
  await expect(page.getByRole("main")).toContainText(/245\sر\.س/);
  await expect(page.getByRole("main")).toContainText(/230\sر\.س/);
  await page.goto("/sell/sheet");
  await page.getByRole("button", { name: "أو اكتب المبالغ بيدك" }).click();
  await card.fill("30 25 40 15 25 55 15 15 10");
  await page.getByLabel("كاش", { exact: true }).fill("15");
  await page.getByRole("button", { name: /احفظ 245/ }).click();
  await expect(page.getByText("هذه المبيعات مسجّلة من قبل")).toBeVisible();
  await page.getByText("إلغاء هذه المبيعات").click();
  await page.getByLabel("سبب الإلغاء").fill("ورقة غلط");
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "ألغِ كل عملياتها" }).click();
  await expect(page.getByRole("heading", { name: "المسجّل اليوم وأمس" })).toHaveCount(0);
});

test("مبيعات الواتساب: رسالة موقّعة تنضاف لحالها، ويراجعها المالك", async ({ page, request, baseURL }) => {
  test.setTimeout(45_000);
  const id = randomUUID().slice(0, 8);
  const email = `wa-${id}@example.com`;
  const phone = `9665${String(Date.now() + test.info().parallelIndex).slice(-8)}`;
  const user = (await api("/auth/v1/signup", { email, password: PASSWORD })).user.id as string;
  const org = await api("/rest/v1/rpc/finish_signup", { p_user_id: user, p_org: `صالون ${id}`, p_owner: "ناصر", p_phone: "966500000000" });
  await api(`/rest/v1/organizations?id=eq.${org}`, { sheet_on: true }, "PATCH");
  const [branch] = await api("/rest/v1/branches", { org_id: org, name: "الضاحية" });
  await api("/rest/v1/barbers", { org_id: org, branch_id: branch.id, name: "عامر" });
  await login(page, email);
  await signedIn(page);
  await page.goto("/sell/sheet");
  await page.getByRole("link", { name: /مبيعات الواتساب/ }).click();
  await page.getByLabel("عامر، الضاحية").fill("05");
  await page.getByRole("button", { name: "ربط" }).click();
  await expect(page.getByText("رقم الجوال غير صحيح")).toBeVisible();
  await page.getByLabel("عامر، الضاحية").fill(phone.replace("966", "0"));
  await page.getByRole("button", { name: "ربط" }).click();
  await expect(page.getByRole("button", { name: "تعديل" })).toBeVisible();

  // تحقق Meta من الرابط
  const url = `${baseURL}/whatsapp`;
  const verify = (token: string) => request.get(`${url}?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=123`);
  expect(await (await verify("local-verify")).text()).toBe("123");
  expect((await verify("wrong")).status()).toBe(403);

  const send = (key: string, secret = "local-secret", from = phone) => {
    const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "1", phone_number_id: "77" }, contacts: [{ profile: { name: "x" }, wa_id: from }], messages: [{ from, id: key, timestamp: String(Math.floor(Date.now() / 1000)), type: "image", image: { id: "555", mime_type: "image/jpeg", sha256: "x" } }] } }] }] });
    return request.post(url, { data: Buffer.from(body), headers: { "content-type": "application/json", "x-hub-signature-256": `sha256=${createHmac("sha256", secret).update(body).digest("hex")}` } });
  };
  const replies = async (to = phone) => ((await (await request.get("http://localhost:54321/graph/sent")).json()) as { to: string; text: { body: string } }[]).filter((m) => m.to === to).map((m) => m.text.body);
  expect((await send(`w1-${id}`, "wrong")).status()).toBe(401);
  expect((await send(`w1-${id}`)).status()).toBe(200);
  await expect.poll(replies).toHaveLength(1);
  expect((await replies())[0]).toMatch(/انضافت مبيعات عامر[\s\S]*شبكة 230\sر\.س، كاش 15\sر\.س\. الإجمالي 245/);
  await send(`w1-${id}`); // نفس الرسالة مرة ثانية من واتساب
  await send(`w2-${id}`); // الموظف أعاد نفس الورقة
  await expect.poll(replies).toHaveLength(2);
  expect((await replies())[1]).toContain("مسجّلة من قبل");
  const stranger = `9665${phone.slice(-7)}0`;
  await send(`w3-${id}`, undefined, stranger);
  await expect.poll(() => replies(stranger)).toHaveLength(1);

  // المالك يراجع ويصحّح
  await page.reload();
  await expect(page.getByRole("heading", { name: "تنتظر مراجعتك: 1" })).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.getByRole("link", { name: /انضافت، وفيها فرق/ }).click();
  await expect(page.getByAltText("الورقة المرسلة")).toHaveAttribute("src", /^data:image\/jpeg;base64,\/9j\//);
  await expect(page.getByText("ما تأكدنا من: 55")).toBeVisible();
  await page.getByLabel("كاش", { exact: true }).fill("15 20");
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: /اعتمد 265/ }).click();
  await expect(page.getByText("راجعتها")).toBeVisible();
  await page.goto("/report");
  await expect(page.getByRole("main")).toContainText(/265\sر\.س/);
});
