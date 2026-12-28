import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const U = {}; // المستخدمون
const X = {}; // بقية المعرّفات

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const admin = async (sql, args) => (await db.query(sql, args)).rows;

/** ينفّذ استعلاماً كأنه من التطبيق: بدور authenticated وهوية المستخدم. */
const as = (user, sql, args = [], role = "authenticated") =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(user ? { sub: user } : {}),
    ]);
    await tx.exec(`set local role ${role}`);
    const r = await tx.query(sql, args);
    return Object.assign(r.rows, { affected: r.affectedRows });
  });

const sell = (user, o = {}) =>
  as(user, "select * from create_sale($1, $2, $3, $4, $5, $6)", [
    o.branch ?? X.b1,
    o.barber ?? X.barber1,
    o.payment === undefined ? "cash" : o.payment,
    JSON.stringify(o.items ?? [{ service_id: X.cut, qty: 1 }]),
    o.total ?? 4000,
    o.key ?? randomUUID(),
  ]).then((r) => r[0]);
const cancel = (user, id, reason = "خطأ في الخدمة") =>
  as(user, "select * from void_sale($1, $2)", [id, reason]).then((r) => r[0]);

const denied = /permission denied/;
const rls = /row-level security/;

before(async () => {
  await db.exec(read("./supabase-shim.sql"));
  const dir = "../../supabase/migrations/";
  for (const f of readdirSync(new URL(dir, import.meta.url)).sort()) await db.exec(read(dir + f));

  for (const n of ["owner", "cashier1", "cashier2", "stopped", "otherOwner", "stranger"]) {
    [{ id: U[n] }] = await admin("insert into auth.users (email) values ($1) returning id", [
      `${n}@example.com`,
    ]);
  }
  const setup = (email, name, branches) =>
    admin("select private.setup_organization($1, $2, 'المالك', $3) id", [email, name, branches]);
  [{ id: X.org }] = await setup("OWNER@example.com", "صالون", ["الأول", "الثاني"]);
  [{ id: X.org2 }] = await setup("otherOwner@example.com", "صالون آخر", ["فرعهم"]);

  const one = async (sql, args) => (await admin(sql, args))[0].id;
  X.b1 = await one("select id from branches where name = 'الأول'");
  X.b2 = await one("select id from branches where name = 'الثاني'");
  X.b3 = await one("select id from branches where name = 'فرعهم'");
  for (const [u, b, on] of [["cashier1", X.b1, true], ["cashier2", X.b2, true], ["stopped", X.b1, false]])
    await admin("insert into profiles (user_id, org_id, role, branch_id, name, active) values ($1, $2, 'cashier', $3, $4, $5)", [U[u], X.org, b, u, on]);
  const barber = (org, b, n) =>
    one("insert into barbers (org_id, branch_id, name) values ($1, $2, $3) returning id", [org, b, n]);
  X.barber1 = await barber(X.org, X.b1, "حلاق 1");
  X.barber2 = await barber(X.org, X.b2, "حلاق 2");
  X.barber3 = await barber(X.org2, X.b3, "حلاق 3");
  const service = (org, n, p) =>
    one("insert into services (org_id, name, price) values ($1, $2, $3) returning id", [org, n, p]);
  X.cut = await service(X.org, "قص شعر", 4000);
  X.beard = await service(X.org, "ذقن", 2500);
  X.foreign = await service(X.org2, "قص", 1000);
  // سعر القص في الفرع الثاني مختلف
  await admin("insert into branch_service_prices values ($1, $2, $3, 5000)", [X.b2, X.cut, X.org]);

  X.sale1 = await sell(U.cashier1);
  X.sale2 = await sell(U.cashier2, { branch: X.b2, barber: X.barber2, total: 5000 });
  X.sale3 = await sell(U.otherOwner, { branch: X.b3, barber: X.barber3, items: [{ service_id: X.foreign, qty: 1 }], total: 1000 });
});

test("الكاشير يشوف فرعه فقط", async () => {
  for (const [t, col] of [["branches", "id"], ["barbers", "branch_id"], ["sales", "branch_id"]]) {
    const rows = await as(U.cashier1, `select ${col} b from ${t}`);
    assert.ok(rows.length > 0, t);
    assert.ok(rows.every((r) => r.b === X.b1), t);
  }
  assert.equal((await as(U.cashier1, "select * from branch_service_prices")).length, 0);
  const items = await as(U.cashier1, "select sale_id from sale_items");
  assert.ok(items.some((i) => i.sale_id === X.sale1.id));
  assert.ok(!items.some((i) => i.sale_id === X.sale2.id));
  assert.deepEqual((await as(U.cashier1, "select user_id from profiles")).map((r) => r.user_id), [U.cashier1]);
});

test("المالك يشوف كل فروعه ولا يشوف منشأة غيره", async () => {
  const b = (await as(U.owner, "select id from branches")).map((r) => r.id).sort();
  assert.deepEqual(b, [X.b1, X.b2].sort());
  for (const t of ["branches", "profiles", "barbers", "services", "branch_service_prices", "sales"]) {
    const rows = await as(U.owner, `select org_id from ${t}`);
    assert.ok(rows.length > 0 && rows.every((r) => r.org_id === X.org), t);
  }
  assert.deepEqual((await as(U.owner, "select id from organizations")).map((r) => r.id), [X.org]);
  assert.equal((await as(U.owner, "select * from sale_items where sale_id = $1", [X.sale3.id])).length, 0);
});

test("الزائر والحساب الموقوف والحساب بدون منشأة ما يوصلون لشيء", async () => {
  const tables = ["organizations", "branches", "profiles", "barbers", "services", "branch_service_prices", "sales", "sale_items"];
  for (const t of tables) {
    await assert.rejects(as(null, `select * from ${t}`, [], "anon"), denied, t);
    assert.equal((await as(U.stranger, `select * from ${t}`)).length, 0, t);
    // الموقوف يقرأ ملفه فقط، عشان نقول له إن حسابه موقوف
    assert.equal((await as(U.stopped, `select * from ${t}`)).length, t === "profiles" ? 1 : 0, t);
  }
  for (const u of [U.stopped, U.stranger]) {
    await assert.rejects(sell(u), /not_allowed/);
    await assert.rejects(cancel(u, X.sale1.id), /not_allowed/);
  }
  await assert.rejects(as(null, "select void_sale($1, 'سبب')", [X.sale1.id], "anon"), denied);
  await assert.rejects(as(U.owner, "select private.setup_organization('a','b','c','{}')"), denied);
});

test("الكاشير ما يبيع إلا في فرعه وبحلاق فرعه", async () => {
  await assert.rejects(sell(U.cashier1, { branch: X.b2, barber: X.barber2, total: 5000 }), /not_allowed/);
  await assert.rejects(sell(U.cashier1, { barber: X.barber2 }), /barber_unavailable/);
  await assert.rejects(sell(U.owner, { branch: X.b3, barber: X.barber3 }), /not_allowed/);
  await assert.rejects(sell(U.cashier1, { items: [{ service_id: X.foreign, qty: 1 }], total: 1000 }), /service_unavailable/);
});

test("السعر من قاعدة البيانات ويختلف بين الفروع", async () => {
  assert.equal(X.sale1.total, 4000);
  assert.equal(X.sale2.total, 5000);
  await assert.rejects(sell(U.cashier1, { total: 100 }), /price_changed/);
  const items = [{ service_id: X.cut, qty: 2 }, { service_id: X.beard, qty: 1 }];
  const s = await sell(U.cashier1, { items, total: 10500, payment: "transfer" });
  assert.equal(s.total, 10500);
  assert.equal(s.payment, "transfer");
  const rows = await as(U.cashier1, "select service_name, price, qty from sale_items where sale_id = $1 order by price", [s.id]);
  assert.deepEqual(rows.slice(), [{ service_name: "ذقن", price: 2500, qty: 1 }, { service_name: "قص شعر", price: 4000, qty: 2 }]);
});

test("البيانات الناقصة أو الغلط مرفوضة", async () => {
  const one = { service_id: X.cut, qty: 1 };
  for (const items of [[], {}, [one, one], [{ qty: 1 }], ...[0, -1, 1.5, 21, "x", null].map((qty) => [{ ...one, qty }])])
    await assert.rejects(sell(U.cashier1, { items }), /invalid_sale/, JSON.stringify(items));
  await assert.rejects(sell(U.cashier1, { payment: null }), /invalid_sale/);
  await assert.rejects(sell(U.cashier1, { payment: "bitcoin" }), /invalid input value/);
});

test("أرقام الإيصالات متسلسلة لكل فرع، والطلب المكرر ما ينشئ عملية ثانية", async () => {
  assert.equal(X.sale2.receipt_no, 1);
  const key = randomUUID();
  const a = await sell(U.cashier1, { key });
  const again = await sell(U.cashier1, { key });
  const b = await sell(U.cashier1);
  assert.equal(again.id, a.id);
  assert.equal(b.receipt_no, a.receipt_no + 1);
});

test("ما أحد يكتب على العمليات مباشرة، ولا يحذفها حتى مفتاح الخادم", async () => {
  for (const u of [U.cashier1, U.owner]) {
    await assert.rejects(as(u, "insert into sales (org_id) values ($1)", [X.org]), denied);
    await assert.rejects(as(u, "update sales set total = 1"), denied);
    await assert.rejects(as(u, "delete from sales"), denied);
    await assert.rejects(as(u, "delete from sale_items"), denied);
    await assert.rejects(as(u, "update sale_items set price = 1"), denied);
    await assert.rejects(as(u, "update branches set next_receipt_no = 1"), denied);
  }
  for (const sql of ["delete from sale_items", "delete from sales", "update sales set total = 1", "update sale_items set price = 1", "truncate sales cascade"])
    await assert.rejects(as(null, sql, [], "service_role"), /sale_is_immutable/, sql);
});

test("الإلغاء يحتاج سبباً، ومرة واحدة، والعملية تبقى", async () => {
  const s = await sell(U.cashier1);
  for (const r of ["", "  ", "لا", null]) await assert.rejects(cancel(U.cashier1, s.id, r), /reason_required/);
  const v = await cancel(U.cashier1, s.id, "  العميل غيّر رأيه ");
  assert.equal(v.void_reason, "العميل غيّر رأيه");
  assert.equal(v.voided_by_name, "cashier1");
  assert.equal(v.total, 4000);
  await assert.rejects(cancel(U.owner, s.id), /already_voided/);
  await assert.rejects(as(null, "update sales set voided_at = null, voided_by = null, voided_by_name = null, void_reason = null where id = $1", [s.id], "service_role"), /sale_is_immutable/);
  assert.equal((await as(U.owner, "select id from sales where id = $1", [s.id])).length, 1);
});

test("من يلغي: الكاشير فرعه ونفس اليوم، والمالك منشأته كلها", async () => {
  await assert.rejects(cancel(U.cashier1, X.sale2.id), /sale_not_found/);
  await assert.rejects(cancel(U.owner, X.sale3.id), /sale_not_found/);
  const [old] = await admin(
    `insert into sales (org_id, branch_id, branch_name, receipt_no, barber_id, barber_name, cashier_id, cashier_name, payment, total, business_day, request_id)
     select org_id, branch_id, branch_name, 9999, barber_id, barber_name, cashier_id, cashier_name, payment, total, business_day - 1, gen_random_uuid()
     from sales where id = $1 returning id`, [X.sale1.id]);
  await assert.rejects(cancel(U.cashier1, old.id), /void_day_passed/);
  assert.ok((await cancel(U.owner, old.id)).voided_at);
});

test("اليوم يبدأ 5 الفجر بتوقيت الرياض", async () => {
  const dayOf = async (at) =>
    (await admin("select private.business_day($1, $2::timestamptz)::text d", [X.org, at]))[0].d;
  assert.equal(await dayOf("2026-01-10 23:30+03"), "2026-01-10");
  assert.equal(await dayOf("2026-01-11 00:30+03"), "2026-01-10");
  assert.equal(await dayOf("2026-01-11 04:59+03"), "2026-01-10");
  assert.equal(await dayOf("2026-01-11 05:00+03"), "2026-01-11");
  const [r] = await admin(
    "select business_day = private.business_day(org_id, created_at) ok from sales where id = $1", [X.sale1.id]);
  assert.equal(r.ok, true);
});

test("الكاشير ما يغيّر الأسعار ولا الإعدادات ولا صلاحياته", async () => {
  const c = U.cashier1;
  for (const sql of ["update services set price = 1", "update barbers set name = 'x'", "update branches set name = 'x'", "update organizations set name = 'x'", "update profiles set name = 'x'", "delete from branch_service_prices"])
    assert.equal((await as(c, sql)).affected, 0, sql);
  await assert.rejects(as(c, "insert into services (org_id, name, price) values ($1, 'x', 1)", [X.org]), rls);
  await assert.rejects(as(c, "insert into barbers (org_id, branch_id, name) values ($1, $2, 'x')", [X.org, X.b1]), rls);
  await assert.rejects(as(c, "insert into branches (org_id, name) values ($1, 'x')", [X.org]), rls);
  await assert.rejects(as(c, "insert into branch_service_prices values ($1, $2, $3, 1)", [X.b1, X.cut, X.org]), rls);
  await assert.rejects(as(c, "update profiles set role = 'owner'"), denied);
  await assert.rejects(as(c, "insert into profiles (user_id, org_id, role, name) values ($1, $2, 'owner', 'x')", [U.stranger, X.org]), denied);
});

test("المالك يضيف فرعاً ثالثاً ويدير منشأته فقط", async () => {
  const o = U.owner;
  const [b] = await as(o, "insert into branches (org_id, name) values ($1, 'الثالث') returning id", [X.org]);
  const [m] = await as(o, "insert into barbers (org_id, branch_id, name) values ($1, $2, 'جديد') returning id", [X.org, b.id]);
  await as(o, "insert into branch_service_prices values ($1, $2, $3, 3000)", [b.id, X.cut, X.org]);
  assert.equal((await sell(o, { branch: b.id, barber: m.id, total: 3000 })).receipt_no, 1);
  await as(o, "delete from branch_service_prices where branch_id = $1", [b.id]);
  assert.equal((await sell(o, { branch: b.id, barber: m.id, total: 4000 })).receipt_no, 2);
  await as(o, "update branches set active = false where id = $1", [b.id]);
  await assert.rejects(sell(o, { branch: b.id, barber: m.id }), /branch_inactive/);

  await assert.rejects(as(o, "insert into branches (org_id, name) values ($1, 'x')", [X.org2]), rls);
  await assert.rejects(as(o, "insert into barbers (org_id, branch_id, name) values ($1, $2, 'x')", [X.org, X.b3]), /foreign key/);
  await assert.rejects(as(o, "update profiles set branch_id = $1 where user_id = $2", [X.b3, U.cashier1]), /foreign key/);
  assert.equal((await as(o, "update services set price = 1 where id = $1", [X.foreign])).affected, 0);
});

test("إيقاف الكاشير يقطع وصوله فوراً، وتغيير الاسم ما يغيّر الإيصال القديم", async () => {
  await as(U.owner, "update profiles set active = false where user_id = $1", [U.cashier2]);
  assert.equal((await as(U.cashier2, "select * from sales")).length, 0);
  await assert.rejects(sell(U.cashier2, { branch: X.b2, barber: X.barber2, total: 5000 }), /not_allowed/);
  await as(U.owner, "update barbers set name = 'اسم جديد' where id = $1", [X.barber2]);
  const [s] = await as(U.owner, "select barber_name from sales where id = $1", [X.sale2.id]);
  assert.equal(s.barber_name, "حلاق 2");
});

// ---------------------------------------------------------------- المشتركون

const today = async () => (await admin("select private.business_day($1, now())::text d", [X.org]))[0].d;
const newUser = async (email) => (await admin("insert into auth.users (email) values ($1) returning id", [email]))[0].id;
const setSub = (user, org, day, off = false) => as(user, "select set_subscriber($1, $2, $3)", [org, day, off]);

test("إدارة المشتركين لمدير النظام فقط", async () => {
  const u = await newUser("t1@example.com");
  for (const who of [U.owner, U.otherOwner, U.cashier1, U.stranger, null]) {
    assert.equal((await as(who, "select is_platform_admin() a"))[0].a, false);
    await assert.rejects(as(who, "select * from list_subscribers()"), /not_allowed/);
    await assert.rejects(as(who, "select add_subscriber($1, 'ص', 'م', 14)", [u]), /not_allowed/);
    await assert.rejects(setSub(who, X.org2, null), /not_allowed/);
  }
  for (const role of ["anon", "service_role"])
    await assert.rejects(as(U.owner, "select * from list_subscribers()", [], role), denied);
  await assert.rejects(as(U.owner, "insert into private.platform_admins values ($1)", [U.owner]), denied);
  await assert.rejects(as(U.otherOwner, "update organizations set trial_last_day = null"), denied);
  await assert.rejects(as(U.otherOwner, "update organizations set suspended = false"), denied);
});

test("المدير يضيف صالوناً، والتجربة 14 يوماً، وما يشوف مبيعات غيره", async () => {
  await admin("insert into private.platform_admins values ($1)", [U.owner]);
  const u = await newUser("t2@example.com");
  const [{ id }] = await as(U.owner, "select add_subscriber($1, 'صالون التجربة', 'سعد', 14) id", [u]);
  const list = await as(U.owner, "select *, trial_last_day - today as left from list_subscribers()");
  const s = list.find((x) => x.id === id);
  assert.deepEqual([s.name, s.owner_name, s.owner_email, s.branches, s.left, s.suspended], ["صالون التجربة", "سعد", "t2@example.com", 0, 14, false]);
  assert.ok(!list.some((x) => x.id === X.org), "صالون المدير ما يظهر");
  assert.deepEqual(new Set((await as(U.owner, "select org_id from sales")).map((r) => r.org_id)), new Set([X.org]));
  assert.deepEqual((await as(U.owner, "select id from organizations")).map((r) => r.id), [X.org]);
  assert.deepEqual((await as(u, "select name from organizations")).map((r) => r.name), ["صالون التجربة"]);
  assert.equal((await as(u, "select id from sales")).length, 0);
  // المالك الجديد يضيف فروعه بنفسه
  await as(u, "insert into branches (org_id, name) values ($1, 'فرعي')", [id]);
  assert.deepEqual((await as(u, "select name from branches")).map((r) => r.name), ["فرعي"]);

  // حساب مربوط بصالون ما ينتقل لصالون ثاني، وما يبقى صالون ناقص
  const before = (await admin("select count(*)::int n from organizations"))[0].n;
  await assert.rejects(as(U.owner, "select add_subscriber($1, 'ص', 'م', 14)", [U.otherOwner]), /profiles_pkey/);
  for (const days of [0, 366, null])
    await assert.rejects(as(U.owner, "select add_subscriber($1, 'ص', 'م', $2)", [await newUser(randomUUID()), days]), /invalid_subscriber/);
  assert.equal((await admin("select count(*)::int n from organizations"))[0].n, before);
});

test("البيع يتوقف بعد آخر يوم أو مع الإيقاف، والقراءة والإلغاء يبقون", async () => {
  const theirs = (key) => sell(U.otherOwner, { branch: X.b3, barber: X.barber3, items: [{ service_id: X.foreign, qty: 1 }], total: 1000, key });
  const day = await today();
  await setSub(U.owner, X.org2, day);
  const key = randomUUID();
  const sale = await theirs(key); // آخر يوم مسموح
  const next = (await admin("select next_receipt_no n from branches where id = $1", [X.b3]))[0].n;

  await admin("update organizations set trial_last_day = $2::date - 1 where id = $1", [X.org2, day]);
  await assert.rejects(theirs(), /subscription_ended/);
  assert.equal((await theirs(key)).id, sale.id); // إعادة محاولة لعملية محفوظة
  assert.ok((await as(U.otherOwner, "select id from sales")).length >= 2);
  assert.ok((await cancel(U.otherOwner, sale.id)).voided_at);
  assert.equal((await admin("select next_receipt_no n from branches where id = $1", [X.b3]))[0].n, next);

  await setSub(U.owner, X.org2, null);
  await theirs();
  await setSub(U.owner, X.org2, null, true);
  await assert.rejects(theirs(), /subscription_ended/);
  await setSub(U.owner, X.org2, null);
  await sell(U.cashier1); // صالون المدير ما يتأثر
  await assert.rejects(setSub(U.owner, X.org, day, true), /subscriber_not_found/);
});

test("ملف المشتركين: إعادة تشغيله آمنة، وأول مدير هو المالك الوحيد", async () => {
  const [first, second, third] = readdirSync(new URL("../../supabase/migrations/", import.meta.url)).sort().map((f) => read(`../../supabase/migrations/${f}`));
  await db.exec(third);
  // فيه أكثر من صالون: ما ينضاف مدير جديد
  assert.deepEqual((await admin("select user_id from private.platform_admins")).map((r) => r.user_id), [U.owner]);

  const real = new PGlite(); // نفس وضع المشروع الحقيقي: صالون واحد ثم الملف الثاني
  await real.exec(read("./supabase-shim.sql") + first);
  await real.exec("insert into auth.users (email) values ('me@example.com'), ('new@example.com')");
  await real.exec("select private.setup_organization('me@example.com', 'ص', 'م', array['1', '2'])");
  await real.exec(second);
  const admins = async () => (await real.query("select u.email from private.platform_admins a join auth.users u on u.id = a.user_id")).rows.map((r) => r.email);
  assert.deepEqual(await admins(), ["me@example.com"]);
  await real.exec("select private.setup_organization('new@example.com', 'ص2', 'م', array['1'])");
  await real.exec(second);
  assert.deepEqual(await admins(), ["me@example.com"]);
  await real.close();
});

test("التسجيل الذاتي: من الخادم فقط، بحدود، ويعطي 14 يوماً", async () => {
  const server = (sql, args) => as(null, sql, args, "service_role");
  const begin = (ip) => server("select begin_signup($1) ok", [ip]).then((r) => r[0].ok);
  const u = await newUser("self@example.com");
  for (const role of ["anon", "authenticated"]) {
    await assert.rejects(as(U.owner, "select begin_signup('x')", [], role), denied);
    await assert.rejects(as(U.owner, "select finish_signup($1, 'ص', 'م', '966501234567')", [u], role), denied);
  }
  const [{ id }] = await server("select finish_signup($1, 'صالون ذاتي', 'فهد', '966501234567') id", [u]);
  const s = (await as(U.owner, "select *, trial_last_day - today as left from list_subscribers()")).find((x) => x.id === id);
  assert.deepEqual([s.name, s.owner_id, s.phone, s.left, s.branches], ["صالون ذاتي", u, "966501234567", 14, 0]);
  await assert.rejects(as(u, "select * from list_subscribers()"), /not_allowed/);
  await assert.rejects(as(u, "select * from private.signups"), denied);
  // فشل الربط ما يترك صالوناً ناقصاً
  const count = async () => (await admin("select count(*)::int n from organizations"))[0].n;
  const before = await count();
  await assert.rejects(server("select finish_signup($1, 'ص', 'م', 'abc')", [await newUser("bad@example.com")]));
  await assert.rejects(server("select finish_signup($1, 'ص', 'م', '966501234567')", [U.otherOwner]), /profiles_pkey/);
  assert.equal(await count(), before);

  for (let i = 0; i < 10; i++) assert.equal(await begin("same"), true);
  assert.equal(await begin("same"), false);
  assert.equal(await begin("different"), true);
  await admin("update private.signup_attempts set created_at = now() - interval '2 hours' where ip_hash = 'same'");
  assert.equal(await begin("same"), true);
  await admin("insert into private.signup_attempts select 'n' || g from generate_series(1, 300) g");
  assert.equal(await begin("another"), false);
  await admin("update private.signup_attempts set created_at = now() - interval '25 hours'");
  assert.equal(await begin("another"), true);
  assert.equal((await admin("select count(*)::int n from private.signup_attempts"))[0].n, 1);
});
