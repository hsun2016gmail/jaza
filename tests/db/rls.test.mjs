import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { JOBS } from "../../lib/permissions.ts";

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
const cancel = (user, id, reason = "خطأ في الطلب") =>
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
    await assert.rejects(as(null, sql, [], "service_role"), /sale_is_immutable|permission denied for table (stock_moves|prep_orders)/, sql);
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

// ---------------------------------------------------------------- المصاريف والرواتب

const expense = (user, o = {}) =>
  as(user, "select add_expense($1, $2, $3, $4, $5, $6) id", [
    o.branch ?? X.b1, o.category ?? "supplies", o.amount ?? 1500, o.note ?? "", o.day ?? X.day, o.key ?? randomUUID(),
  ]).then((r) => r[0].id);
const adjust = (o = {}) =>
  as(o.user ?? U.owner, "select add_adjustment($1, $2, $3, $4, $5, $6) id", [
    o.barber ?? X.w, o.kind ?? "advance", o.amount ?? 10000, o.note ?? "", o.day ?? "2025-03-10", o.key ?? randomUUID(),
  ]).then((r) => r[0].id);
const setPay = (salary, bp, month, user = U.owner, barber = X.w) =>
  as(user, "select set_pay($1, $2, $3, $4)", [barber, salary, bp, month]);
const pay = (month, net, user = U.owner) => as(user, "select pay_worker($1, $2, $3) id", [X.w, month, net]).then((r) => r[0].id);
const report = (month, user = U.owner) => as(user, "select month_report($1) r", [month]).then((r) => r[0].r);
const worker = async (month) => (await report(month)).workers.find((w) => w.barber_id === X.w);
/** عملية قديمة بتاريخ محدد، بصلاحية المدير لأن create_sale تسجّل اليوم فقط */
let oldNo = 500000;
const oldSale = (day, total, branch = X.b1) =>
  admin(`insert into sales (org_id, branch_id, branch_name, receipt_no, barber_id, barber_name, cashier_id, cashier_name, payment, total, business_day, request_id)
    values ($1, $2, 'ف', $3, $4, 'عامل', $5, 'م', 'cash', $6, $7, gen_random_uuid()) returning id`, [X.org, branch, oldNo++, X.w, U.owner, total, day]).then((r) => r[0].id);

test("المصاريف: الكاشير فرعه واليوم فقط، والإلغاء بسبب، ولا كتابة مباشرة", async () => {
  X.day = await today();
  const id = await expense(U.cashier1);
  await assert.rejects(expense(U.cashier1, { branch: X.b2 }), /not_allowed/);
  await assert.rejects(expense(U.owner, { branch: X.b3 }), /not_allowed/);
  await assert.rejects(expense(U.stopped), /not_allowed/);
  await assert.rejects(expense(U.cashier1, { day: "2025-01-01" }), /invalid_day/);
  await assert.rejects(expense(U.owner, { day: "2999-01-01" }), /invalid_day/);
  for (const bad of [{ amount: 0 }, { amount: -5 }, { category: "x" }, { category: "other" }]) await assert.rejects(expense(U.owner, bad), /check constraint/);

  const key = randomUUID();
  const same = await expense(U.cashier1, { key });
  assert.equal(await expense(U.cashier1, { key }), same); // إعادة محاولة
  await assert.rejects(expense(U.cashier1, { key, amount: 99 }), /already_saved/);

  const byOwner = await expense(U.owner);
  const other = await expense(U.owner, { branch: X.b2 });
  const seen = (await as(U.cashier1, "select id, branch_id from expenses")).map((e) => e.id);
  assert.ok(seen.includes(id) && !seen.includes(other));
  assert.equal((await as(U.otherOwner, "select * from expenses")).length, 0);

  const cancelIt = (user, x, reason = "سجلته غلط") => as(user, "select void_expense($1, $2)", [x, reason]);
  await assert.rejects(cancelIt(U.cashier1, byOwner), /not_allowed/);
  await assert.rejects(cancelIt(U.cashier2, id), /not_allowed/);
  await assert.rejects(cancelIt(U.otherOwner, id), /not_allowed/);
  await assert.rejects(cancelIt(U.cashier1, id, " "), /reason_required/);
  await cancelIt(U.cashier1, id);
  await assert.rejects(cancelIt(U.owner, id), /not_allowed/); // مرة وحدة
  for (const t of ["expenses", "barber_pay", "pay_adjustments", "payroll"]) {
    await assert.rejects(as(U.owner, `delete from ${t}`), denied, t);
    await assert.rejects(as(U.owner, `update ${t} set org_id = org_id`), denied, t);
  }
});

test("الرواتب: راتب ونسبة وسلف وخصومات، وكل شهر براتبه", async () => {
  [{ id: X.w }] = await as(U.owner, "insert into barbers (org_id, branch_id, name) values ($1, $2, 'عامل') returning id", [X.org, X.b1]);
  await setPay(100000, 4000, "2025-03-01"); // 1000 ريال + 40%
  await oldSale("2025-03-01", 10001);
  await oldSale("2025-03-31", 20000, X.b2); // باع في الفرع الثاني
  await oldSale("2025-04-01", 50000);
  const canceled = await oldSale("2025-03-15", 70000);
  await cancel(U.owner, canceled);
  await adjust({ amount: 30000 });
  await adjust({ kind: "deduction", amount: 5000, note: "تأخير" });
  await assert.rejects(adjust({ kind: "deduction" }), /check constraint/); // الخصم لازم له سبب

  let w = await worker("2025-03-01");
  assert.deepEqual([w.sales, w.commission, w.advances, w.deductions, w.net], [30001, 12000, 30000, 5000, 77000]);
  assert.equal((await worker("2025-02-01"))?.has_terms ?? false, false);

  // تغيير الراتب من أبريل ما يمس مارس
  await setPay(0, 5000, "2025-04-01");
  assert.equal((await worker("2025-03-01")).net, 77000);
  assert.equal((await worker("2025-04-01")).net, 25000);

  // الصرف
  await assert.rejects(pay("2025-03-01", 77001), /amount_changed/);
  await assert.rejects(pay((await today()).slice(0, 8) + "01", 0), /month_not_finished/);
  const id = await pay("2025-03-01", 77000);
  await assert.rejects(pay("2025-03-01", 77000), /month_paid/);
  await assert.rejects(adjust(), /month_paid/);
  await setPay(999900, 0, "2025-03-01"); // الشهر المصروف ثابت
  await cancel(U.owner, (await admin("select id from sales where barber_id = $1 and total = 20000", [X.w]))[0].id);
  w = await worker("2025-03-01");
  assert.deepEqual([w.salary, w.sales, w.net, w.payroll_id], [100000, 30001, 77000, id]);

  // التراجع عن الصرف يرجع الحساب الحي
  await as(U.owner, "select void_payroll($1, 'انصرف بالغلط')", [id]);
  w = await worker("2025-03-01");
  assert.deepEqual([w.salary, w.sales, w.payroll_id], [999900, 10001, null]);

  await setPay(0, 0, "2025-03-01");
  await assert.rejects(pay("2025-03-01", -35000), /net_negative/);
});

test("الرواتب والصافي للمالك فقط، وكل منشأة لحالها", async () => {
  for (const user of [U.cashier1, U.stopped, U.stranger]) {
    await assert.rejects(report("2025-03-01", user), /not_allowed/);
    await assert.rejects(setPay(1, 1, "2025-03-01", user), /not_allowed/);
    await assert.rejects(adjust({ user }), /not_allowed/);
    await assert.rejects(pay("2025-03-01", 0, user), /not_allowed/);
    for (const t of ["fixed_costs", "barber_pay", "pay_adjustments", "payroll"])
      assert.equal((await as(user, `select * from ${t}`)).length, 0, t);
  }
  await assert.rejects(setPay(1, 1, "2025-03-01", U.otherOwner), /not_allowed/);
  await assert.rejects(adjust({ user: U.otherOwner }), /not_allowed/);
  assert.ok(!(await report("2025-03-01", U.otherOwner)).workers.some((w) => w.barber_id === X.w));
  assert.equal((await as(U.otherOwner, "select * from barber_pay")).length, 0);
  for (const f of ["month_report('2025-01-01')", "void_payroll(gen_random_uuid(), 'abc')", `private.wages('${X.org}', '2025-03-01')`])
    await assert.rejects(as(U.owner, `select ${f}`, [], f.startsWith("private") ? "authenticated" : "anon"), denied, f);
});

test("الإيجار يتوزع بدون هللة ناقصة، وصافي الشهر صحيح", async () => {
  const add = (user, branch, amount, months, start) =>
    as(user, "insert into fixed_costs (org_id, branch_id, name, amount, months, start_month) values ($1, $2, 'إيجار', $3, $4, $5) returning id", [X.org, branch, amount, months, start]);
  await assert.rejects(add(U.cashier1, X.b1, 1, 1, "2024-01-01"), rls);
  await assert.rejects(add(U.owner, X.b3, 1, 1, "2024-01-01"), /foreign key/);
  await assert.rejects(add(U.owner, X.b1, 1, 1, "2024-01-15"), /check constraint/);

  const [{ id }] = await add(U.owner, X.b1, 100000, 12, "2024-05-01"); // 1000 ريال ما تنقسم على 12
  const fixed = async (m) => (await report(m)).branches.find((b) => b.id === X.b1).fixed;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += await fixed(new Date(Date.UTC(2024, 4 + i, 1)).toISOString().slice(0, 10));
  assert.equal(sum, 100000);
  assert.equal(await fixed("2024-04-01"), 0);
  assert.equal(await fixed("2025-05-01"), await fixed("2024-05-01")); // سنة جديدة

  await as(U.owner, "update fixed_costs set end_month = '2024-06-01' where id = $1", [id]);
  assert.ok((await fixed("2024-06-01")) > 0);
  assert.equal(await fixed("2024-07-01"), 0);
  await assert.rejects(as(U.owner, "update fixed_costs set amount = 1"), denied);

  // شهر كامل محسوب باليد: مبيعات 200، مصاريف 30 (وملغي)، إيجار 50، راتب 20 + 10% ناقص خصم 5
  await setPay(2000, 1000, "2023-02-01");
  await oldSale("2023-02-28", 20000);
  await expense(U.owner, { amount: 1000, day: "2023-02-01" });
  await expense(U.owner, { amount: 2000, category: "bills", day: "2023-02-28" });
  await expense(U.owner, { amount: 9999, day: "2023-03-01" });
  await as(U.owner, "select void_expense($1, 'سجلته غلط')", [await expense(U.owner, { amount: 7777, day: "2023-02-10" })]);
  await adjust({ kind: "deduction", amount: 500, note: "تأخير", day: "2023-02-05" });
  await adjust({ amount: 300, day: "2023-02-05" }); // السلفة ما تغيّر الصافي
  await add(U.owner, X.b1, 5000, 1, "2023-02-01");
  const b = (await report("2023-02-15")).branches.find((x) => x.id === X.b1);
  assert.deepEqual([b.sales, b.expenses, b.fixed, b.wages], [20000, { supplies: 1000, bills: 2000 }, 5000, 2000 + 2000 - 500]);
});

test("ملف الحسابات آمن لو تشغّل مرتين", async () => {
  const before = await report("2023-02-01");
  await db.exec(read("../../supabase/migrations/20261228300000_accounts.sql"));
  assert.deepEqual(await report("2023-02-01"), before);
  assert.equal((await as(U.cashier1, "select * from payroll")).length, 0);
});

test("المراجعة والكاميرا: للمالك فقط، وكل منشأة لحالها، والملف آمن لو تكرر", async () => {
  const key = `void:${randomUUID()}`;
  const mark = (user, org = X.org, k = key) => as(user, "insert into review_marks (org_id, item_key, note) values ($1, $2, 'تمام')", [org, k]);
  await mark(U.owner);
  await assert.rejects(mark(U.owner), /review_marks_pkey/);
  await assert.rejects(mark(U.owner, X.org, "x"), /check constraint/);
  await assert.rejects(mark(U.owner, X.org2), rls);
  for (const u of [U.cashier1, U.stopped, U.stranger, U.otherOwner]) {
    await assert.rejects(mark(u, X.org, `gap:${randomUUID()}`), rls);
    assert.equal((await as(u, "select * from review_marks")).length, 0);
    assert.equal((await as(u, "delete from review_marks")).affected, 0);
    assert.equal((await as(u, "update branches set camera_name = 'x' where id = $1", [X.b1])).affected, 0);
  }
  await assert.rejects(as(null, "select * from review_marks", [], "anon"), denied);
  assert.equal((await as(U.owner, "update branches set camera_name = 'كاميرا 2', camera_offset_minutes = -3 where id = $1", [X.b1])).affected, 1);
  await assert.rejects(as(U.owner, "update branches set next_receipt_no = 1"), denied);
  await db.exec(read("../../supabase/migrations/20261228400000_review.sql"));
  assert.equal((await as(U.owner, "select camera_offset_minutes o from branches where id = $1", [X.b1]))[0].o, -3);
  assert.equal((await as(U.owner, "delete from review_marks")).affected, 1);
});

test("الخصم والبيع بدون موظف: حدود الكاشير والمالك، والطلب القديم يبقى شغالاً", async () => {
  const sale = (user, { discount = 0, total = 4000 - discount, barber = X.barber1, key = randomUUID() } = {}) =>
    as(user, "select * from create_sale($1, $2, 'cash', $3, $4, $5, $6)", [
      X.b1, barber, JSON.stringify([{ service_id: X.cut, qty: 1 }]), total, key, discount,
    ]).then((r) => r[0]);
  const setting = (user, sql) => as(user, `update organizations set ${sql} where id = $1`, [X.org]);

  assert.equal((await sell(U.cashier1)).discount, 0); // بدون p_discount
  await assert.rejects(sale(U.cashier1, { discount: 1 }), /discount_not_allowed/);
  assert.equal((await setting(U.cashier1, "cashier_max_discount = 100")).affected, 0);
  await assert.rejects(setting(U.owner, "cashier_max_discount = 101"), /check constraint/);
  await assert.rejects(setting(U.owner, "activity = 'x'"), /check constraint/);
  await assert.rejects(setting(U.owner, "trial_last_day = null"), denied);
  assert.equal((await setting(U.owner, "cashier_max_discount = 10, activity = 'repair'")).affected, 1);

  const s = await sale(U.cashier1, { discount: 400 });
  assert.deepEqual([s.total, s.discount], [3600, 400]);
  await assert.rejects(sale(U.cashier1, { discount: 401 }), /discount_not_allowed/);
  for (const discount of [-1, 4000, 5000]) await assert.rejects(sale(U.owner, { discount }), /invalid_discount/);
  await assert.rejects(sale(U.owner, { discount: null, total: 4000 }), /invalid_discount/);
  await assert.rejects(sale(U.owner, { discount: 400, total: 4000 }), /price_changed/);
  assert.equal((await sale(U.owner, { discount: 3999 })).total, 1);

  await assert.rejects(sale(U.owner, { barber: null }), /worker_required/);
  await setting(U.owner, "sell_without_worker = true");
  const none = await sale(U.cashier1, { barber: null });
  assert.deepEqual([none.barber_id, none.barber_name], [null, null]);
  await assert.rejects(sale(U.cashier1, { barber: X.barber2 }), /barber_unavailable/);
  await assert.rejects(admin("update sales set discount = 0 where id = $1", [s.id]), /sale_is_immutable/);
  assert.ok((await cancel(U.owner, none.id)).voided_at);
  await assert.rejects(as(null, "select create_sale($1, $2, 'cash', '[]', 1, $1)", [X.b1, X.barber1], "anon"), denied);

  const before = (await admin("select count(*)::int n from sales"))[0].n;
  await db.exec(read("../../supabase/migrations/20261229000000_services.sql"));
  await db.exec(read("../../supabase/migrations/20261229100000_options.sql")); await db.exec(read("../../supabase/migrations/20261229200000_loyalty.sql")); // نفس الترتيب، لأنه يحدّث create_sale بعده
  assert.equal((await admin("select count(*)::int n from sales"))[0].n, before);
  assert.equal((await as(U.owner, "select cashier_max_discount m from organizations"))[0].m, 10);
  await sale(U.cashier1, { discount: 400 });
});

test("الأنواع والإضافات ورقم الطلب: السعر من قاعدة البيانات، والاختيار الغلط مرفوض", async () => {
  const J = JSON.stringify;
  const sizes = [{ name: "وسط", price: 0 }, { name: "كبير", price: 300 }];
  const extras = [{ name: "شوفان", price: 400 }, { name: "شوت", price: 200 }];
  const [{ id }] = await as(U.owner, "insert into services (org_id, name, price, category, sizes, extras) values ($1, 'لاتيه', 1600, 'ساخن', $2, $3) returning id", [X.org, J(sizes), J(extras)]);
  for (const bad of [{}, [{ name: "أ" }], [{ name: "", price: 1 }], [{ name: "أ", price: -1 }], [{ name: "أ", price: 1.5 }], [{ name: "أ", price: 1 }, { name: "أ", price: 2 }], ["أ"], null, Array.from({ length: 11 }, (_, i) => ({ name: `${i}`, price: 0 }))])
    await assert.rejects(as(U.owner, "update services set sizes = $1 where id = $2", [J(bad), id]), /check constraint/, J(bad));
  assert.equal((await as(U.cashier1, "update services set category = 'x' where id = $1", [id])).affected, 0);

  const item = (o) => ({ service_id: id, qty: 1, size: "وسط", ...o });
  const s = await sell(U.cashier1, {
    items: [item({ size: "كبير", extras: ["شوت", "شوفان"], qty: 2 }), item(), { service_id: X.beard, qty: 1 }],
    total: 2 * 2500 + 1600 + 2500,
  });
  const lines = await as(U.cashier1, "select options, price, qty from sale_items where sale_id = $1 order by line", [s.id]);
  assert.deepEqual([...lines], [{ options: "كبير، شوفان، شوت", price: 2500, qty: 2 }, { options: "وسط", price: 1600, qty: 1 }, { options: "", price: 2500, qty: 1 }]);

  for (const [items, error] of [
    [[{ service_id: id, qty: 1 }], /service_unavailable/], // بدون نوع
    [[item({ size: "ضخم" })], /service_unavailable/],
    [[item({ extras: ["لوز"] })], /service_unavailable/],
    [[item({ extras: ["شوت", "شوت"] })], /service_unavailable/],
    [[{ service_id: X.beard, qty: 1, size: "كبير" }], /service_unavailable/],
    [[item(), item()], /invalid_sale/],
    [[item({ extras: ["شوت", "شوفان"] }), item({ extras: ["شوفان", "شوت"] })], /invalid_sale/],
    [[item({ extras: "شوت" })], /invalid_sale/],
    [[item({ size: 1 })], /invalid_sale/],
    [["x"], /invalid_sale/],
    [[item({ size: "كبير" })], /price_changed/], // السعر بدون زيادة النوع
  ]) await assert.rejects(sell(U.cashier1, { items, total: 1600 }), error, J(items));

  const again = await sell(U.cashier1);
  assert.equal(again.order_no, s.order_no + 1);
  assert.equal(again.receipt_no, s.receipt_no + 1);
  await cancel(U.owner, again.id);
  assert.equal((await sell(U.cashier1)).order_no, s.order_no + 2); // رقم الملغاة ما يتكرر

  const before = await admin("select * from sale_items order by sale_id, service_id, options");
  await db.exec(read("../../supabase/migrations/20261229100000_options.sql")); await db.exec(read("../../supabase/migrations/20261229200000_loyalty.sql"));
  assert.deepEqual(await admin("select * from sale_items order by sale_id, service_id, options"), before);
});

test("ملف الإضافات يشتغل فوق عمليات قديمة فيها أكثر من بند", async () => {
  const old = new PGlite();
  await old.exec(read("./supabase-shim.sql"));
  const dir = "../../supabase/migrations/";
  const files = readdirSync(new URL(dir, import.meta.url)).sort();
  const options = files.indexOf("20261229100000_options.sql");
  for (const f of files.slice(0, options)) await old.exec(read(dir + f));
  await old.exec(`
    insert into auth.users (email) values ('a@example.com');
    select private.setup_organization('a@example.com', 'م', 'أ', array['ف']);
    insert into services (org_id, name, price) select id, n, 100 from organizations, unnest(array['س', 'ص']) n;
    insert into sales (org_id, branch_id, branch_name, receipt_no, cashier_id, cashier_name, payment, total, business_day, request_id)
      select b.org_id, b.id, 'ف', n, p.user_id, 'أ', 'cash', 200, '2026-01-01', gen_random_uuid() from branches b, profiles p, generate_series(1, 2) n;
    insert into sale_items select s.id, v.id, v.name, 100, 1 from sales s, services v;`);
  await old.exec(read(dir + files[options]));
  const { rows } = await old.query("select count(*)::int n, min(options) o, (select count(order_no)::int from sales) numbered from sale_items");
  assert.deepEqual(rows, [{ n: 4, o: "", numbered: 0 }]);
  await old.close();
});

test("الولاء: الأختام من العمليات، والمكافأة مرة وحدة، والإلغاء يرجّعها، والجوالات محمية", async () => {
  const set = (u, sql) => as(u, `update organizations set ${sql} where id = $1`, [X.org]);
  const phone = "966501112223";
  const buy = (o = {}) =>
    as(o.user ?? U.cashier1, "select * from create_sale($1, $2, 'cash', $3, $4, $5, $6, $7)", [
      o.branch ?? X.b1, o.barber ?? X.barber1, JSON.stringify([{ service_id: o.service ?? X.cut, qty: 1 }]), o.total ?? 4000, o.key ?? randomUUID(), o.discount ?? 0,
      o.customer === null ? null : JSON.stringify({ phone, ...o.customer }),
    ]).then((r) => r[0]);
  const card = async (u = U.cashier1, p = phone) => (await as(u, "select customer_card($1) c", [p]))[0].c;

  await as(U.owner, "update profiles set active = true where user_id = $1", [U.cashier2]); // أوقفه اختبار سابق
  await assert.rejects(buy(), /loyalty_off/);
  await assert.rejects(set(U.owner, "loyalty_every = 2, loyalty_value = 0"), /check constraint/);
  assert.equal((await set(U.cashier1, "loyalty_every = 1")).affected, 0);
  await set(U.owner, "loyalty_every = 2, loyalty_value = 3000");
  for (const customer of [{ phone: "0501112223" }, { phone: null }, { redeem: "x" }, { name: "x".repeat(101) }])
    await assert.rejects(buy({ customer }), /invalid_customer/, JSON.stringify(customer));

  assert.equal(await card(), null);
  await assert.rejects(buy({ customer: { redeem: true }, total: 1000 }), /reward_unavailable/);
  const first = await buy({ customer: { name: "فهد" } });
  await buy({ user: U.cashier2, branch: X.b2, barber: X.barber2, total: 5000 }); // الفرع الثاني يكمل نفس البطاقة، والاسم يبقى
  const { token, ...rest } = await card();
  assert.deepEqual(rest, { phone, name: "فهد", stamps: 2, every: 2, value: 3000, reward: "" });
  // رابط العميل بدون دخول: بدون جواله
  const shown = async (t = token) => (await as(null, "select public_card($1) c", [t], "anon"))[0].c;
  assert.deepEqual(await shown(), { name: "فهد", stamps: 2, every: 2, value: 3000, reward: "", org: (await admin("select name from organizations where id = $1", [X.org]))[0].name, activity: (await admin("select activity from organizations where id = $1", [X.org]))[0].activity, logo: null });
  assert.equal(await shown(randomUUID()), null);
  const scan = async (u) => (await as(u, "select customer_by_card($1) c", [token]))[0].c;
  assert.equal((await scan(U.cashier2)).phone, phone);
  assert.equal(await scan(U.otherOwner), null);
  await assert.rejects(scan(U.stranger), /not_allowed/);
  await assert.rejects(as(null, "select customer_by_card($1)", [token], "anon"), denied);

  await cancel(U.cashier1, first.id);
  assert.equal((await card()).stamps, 1);
  await assert.rejects(buy({ customer: { redeem: true }, total: 1000 }), /reward_unavailable/);
  await buy();
  await assert.rejects(buy({ customer: { redeem: true } }), /price_changed/);
  const key = randomUUID();
  const used = await buy({ customer: { redeem: true }, total: 1000, key });
  assert.deepEqual([used.total, used.discount, used.reward, used.stamps_used], [1000, 3000, 3000, 2]);
  assert.equal((await buy({ customer: { redeem: true }, total: 1000, key })).id, used.id); // إعادة المحاولة
  assert.equal((await card()).stamps, 0);
  await assert.rejects(buy({ customer: { redeem: true }, total: 1000 }), /reward_unavailable/);
  await cancel(U.owner, used.id);
  assert.equal((await card()).stamps, 2);
  // المكافأة تغطي المبلغ كله، مع خصم يدوي من المالك
  const free = await buy({ user: U.owner, service: X.beard, discount: 500, total: 0, customer: { redeem: true } });
  assert.deepEqual([free.total, free.discount, free.reward], [0, 2500, 2000]);
  await assert.rejects(admin("insert into sales (org_id, branch_id, branch_name, receipt_no, cashier_id, cashier_name, payment, total, business_day, request_id) values ($1, $2, 'x', 99999, $3, 'x', 'cash', 0, '2026-01-01', $4)", [X.org, X.b1, U.owner, randomUUID()]), /check constraint/);

  // الصلاحيات
  for (const u of [U.owner, U.cashier1]) await assert.rejects(as(u, "select * from customers"), denied);
  for (const fn of ["customer_card('1')", `sale_customer('${free.id}')`, "list_customers()", `forget_customer('${free.id}')`])
    await assert.rejects(as(null, `select ${fn}`, [], "anon"), denied, fn);
  for (const u of [U.stranger, U.stopped]) await assert.rejects(card(u), /not_allowed/);
  assert.equal(await card(U.otherOwner), null);
  const of = async (u) => (await as(u, "select sale_customer($1) c", [free.id]))[0].c;
  assert.equal((await of(U.cashier1)).phone, phone);
  for (const u of [U.cashier2, U.otherOwner]) assert.equal(await of(u), null);
  await assert.rejects(as(U.cashier1, "select * from list_customers()"), /not_allowed/);
  assert.equal((await as(U.otherOwner, "select * from list_customers()")).length, 0);
  const [row] = await as(U.owner, "select * from list_customers('50111')");
  assert.deepEqual([row.name, row.stamps, row.visits, Number(row.spent)], ["فهد", 0, 3, 9000]);
  assert.equal((await as(U.owner, "select * from list_customers('سالم')")).length, 0);

  await db.exec(read("../../supabase/migrations/20261229200000_loyalty.sql"));
  await assert.rejects(as(U.otherOwner, "select forget_customer($1)", [row.id]), /customer_not_found/);
  await assert.rejects(as(U.cashier1, "select forget_customer($1)", [row.id]), /not_allowed/);
  await as(U.owner, "select forget_customer($1)", [row.id]);
  assert.equal((await as(U.owner, "select * from list_customers()")).length, 0);
  assert.equal(await of(U.owner), null);
  assert.equal(await shown(), null);
  assert.equal((await admin("select count(*)::int n from customers where phone = $1 or name = 'فهد'", [phone]))[0].n, 0);
  await set(U.owner, "loyalty_every = 0");
});

test("الصلاحيات: المالك يحددها، وقاعدة البيانات تفرض كل وحدة", async () => {
  await db.exec(read("../../supabase/migrations/20261230000000_permissions.sql")); // إعادة التشغيل آمنة
  const set = (list, by = U.owner, who = U.cashier1) => as(by, "update profiles set permissions = $1 where user_id = $2", [list, who]);
  const all = ["sell", "void", "discount", "report", "expenses"];
  const [me] = await as(U.cashier1, "select permissions from profiles");
  assert.deepEqual(me.permissions, all); // الحسابات الحالية ما تغيّرت

  // ما أحد يرفع صلاحياته بنفسه، ولا مالك منشأة ثانية
  for (const by of [U.cashier1, U.cashier2, U.otherOwner]) assert.equal((await set(["void_any"], by)).affected, 0);
  await assert.rejects(set(["admin"]), /check constraint/);
  await assert.rejects(set([null]), /check constraint/);

  const spend = (u = U.cashier1) => as(u, "select add_expense($1, 'supplies', 500, '', $2, $3) id", [X.b1, X.day, randomUUID()]);
  X.day = (await admin("select private.business_day($1, now())::text d", [X.org]))[0].d;
  const count = async (sql, u = U.cashier1) => (await as(u, `select count(*)::int n from ${sql}`))[0].n;
  await spend();
  const others = await sell(U.owner);
  const past = (await admin(
    `insert into sales (org_id, branch_id, branch_name, receipt_no, cashier_id, cashier_name, payment, total, business_day, request_id)
     values ($1, $2, 'x', 88001, $3, 'x', 'cash', 1000, '2026-01-02', $4) returning id`, [X.org, X.b1, U.cashier1, randomUUID()]))[0].id;

  await set(["sell"]);
  const own = await sell(U.cashier1);
  const visible = (await as(U.cashier1, "select id, cashier_id, business_day::text d from sales"));
  assert.ok(visible.some((s) => s.id === own.id) && visible.every((s) => s.cashier_id === U.cashier1 && s.d === X.day));
  assert.equal(await count(`sale_items where sale_id = '${others.id}'`), 0);
  assert.equal(await count("expenses"), 0);
  await assert.rejects(spend(), /not_allowed/);
  await assert.rejects(cancel(U.cashier1, own.id), /not_allowed/);
  await as(U.owner, "update organizations set cashier_max_discount = 50 where id = $1", [X.org]);
  const off = () => as(U.cashier1, "select * from create_sale($1, $2, 'cash', $3, 3900, $4, 100)", [X.b1, X.barber1, JSON.stringify([{ service_id: X.cut, qty: 1 }]), randomUUID()]);
  await assert.rejects(off(), /discount_permission/);
  await set(["sell", "discount", "void"]);
  await off();
  await assert.rejects(cancel(U.cashier1, others.id), /sale_not_found/); // ما يشوفها فما يلغيها
  await assert.rejects(cancel(U.cashier1, past), /sale_not_found|void_day_passed/);
  await cancel(U.cashier1, own.id);

  // المحاسب: يشوف وما يبيع
  await set(["report", "expenses"]);
  await assert.rejects(sell(U.cashier1), /not_allowed/);
  await assert.rejects(as(U.cashier1, "select customer_card('966500000001')"), /not_allowed/);
  assert.equal(await count(`sales where id in ('${others.id}', '${past}')`), 2);
  assert.equal(await count("sales where branch_id <> (select id from branches)"), 0);
  assert.ok((await count("expenses")) > 0);
  const [spent] = await spend();
  await set(["report"]);
  await assert.rejects(as(U.cashier1, "select void_expense($1, 'سجلته غلط')", [spent.id]), /not_allowed/);

  // المشرف: يلغي أيام سابقة من فرعه فقط
  await set([...all, "void_any"]);
  const elsewhere = await sell(U.owner, { branch: X.b2, barber: X.barber2, total: 5000 });
  await assert.rejects(cancel(U.cashier1, elsewhere.id), /sale_not_found/);
  await cancel(U.cashier1, past);
  await set(all);
  // المالك والاشتراك العادي ما تأثروا
  await cancel(U.owner, others.id);
});

test("بيانات المحل: المالك فقط يعدّلها، والشعار صورة آمنة، ونسخة الإيصال بدون بيانات خاصة", async () => {
  await db.exec(read("../../supabase/migrations/20261230100000_shop.sql"));
  const logo = (u, image) => as(u, "select set_logo($1)", [image]);
  const png = "data:image/png;base64,iVBORw0KGgo=";
  const id = async () => (await admin("select logo_id from organizations where id = $1", [X.org]))[0].logo_id;
  const get = async (x) => (await as(null, "select get_logo($1) i", [x], "anon"))[0].i;
  await assert.rejects(logo(U.cashier1, png), /not_allowed/);
  for (const bad of ["data:image/svg+xml;base64,AAAA", "https://x.com/a.png", 'data:image/png;base64,AA"><script>', "data:image/png;base64," + "A".repeat(200001)])
    await assert.rejects(logo(U.owner, bad), /check constraint/, bad.slice(0, 40));
  await logo(U.owner, png);
  const first = await id();
  assert.equal(await get(first), png);
  await logo(U.owner, "data:image/jpeg;base64,/9j/AAAA");
  assert.notEqual(await id(), first);
  assert.equal(await get(first), null);
  await assert.rejects(as(U.owner, "select * from org_logos"), denied);
  await assert.rejects(as(U.owner, "update organizations set logo_id = null"), denied);

  assert.equal((await as(U.cashier1, "update organizations set address = 'x'")).affected, 0);
  await assert.rejects(as(U.owner, "update organizations set cr_number = '123'"), /check constraint/);
  await as(U.owner, "update organizations set cr_number = '1010101010', contact_phone = '0501234567'");
  assert.equal((await admin("select count(*)::int n from organizations where cr_number <> ''"))[0].n, 1);

  const sale = await sell(U.cashier1);
  const open = async (x) => (await as(null, "select public_receipt($1) r", [x], "anon"))[0].r;
  const r = await open(sale.id);
  assert.deepEqual([r.org.cr_number, r.sale.total, r.sale.items.length], ["1010101010", 4000, 1]);
  for (const hidden of ["cashier", "customer", "void_reason", "org_id"]) assert.ok(!JSON.stringify(r).includes(hidden), hidden);
  assert.equal(await open(randomUUID()), null);
  await assert.rejects(as(null, "select * from sales", [], "anon"), denied);
  await logo(U.owner, null);
  assert.equal(await id(), null);
});

test("المخزون: البيع ينقص المكونات والإلغاء يرجّعها، والحركات محمية وما تتكرر", async () => {
  await db.exec(read("../../supabase/migrations/20261231000000_stock.sql"));
  const grant = (list, who = U.cashier1) => as(U.owner, "update profiles set permissions = $1 where user_id = $2", [list, who]);
  const all = ["sell", "void", "discount", "report", "expenses"];
  const item = async (name, unit, u = U.owner, org = X.org) => (await as(u, "insert into stock_items (org_id, name, unit) values ($1, $2, $3) returning id", [org, name, unit]))[0].id;
  const [milk, oat, cup] = [await item("حليب", "ml"), await item("شوفان", "ml"), await item("كوب", "piece")];
  const foreign = await item("حليب", "ml", U.otherOwner, X.org2);
  await assert.rejects(item("x", "g", U.cashier1), rls);
  await assert.rejects(item("x", "kg"), /check constraint/);
  await assert.rejects(as(U.owner, "update stock_items set unit = 'g'"), denied);

  const move = (u, kind, qty, o = {}) => as(u, "select move_stock($1, $2, $3, $4, $5, $6, $7)", [o.branch ?? X.b1, o.item ?? milk, kind, qty, o.note ?? "", o.key ?? randomUUID(), o.to ?? null]);
  const level = async (i = milk, b = X.b1) => Number((await admin("select qty from stock_levels where item_id = $1 and branch_id = $2", [i, b]))[0]?.qty ?? NaN);
  const key = randomUUID();
  await move(U.owner, "receive", 5000, { key });
  await move(U.owner, "receive", 5000, { key }); // انقطع النت وانعاد الطلب
  assert.equal(await level(), 5000);
  await assert.rejects(move(U.owner, "waste", 100), /reason_required/);
  await move(U.owner, "waste", 100.5, { note: "انكب" });
  await move(U.owner, "count", 4000);
  await move(U.owner, "transfer", 1000, { to: X.b2 });
  assert.deepEqual([await level(), await level(milk, X.b2)], [3000, 1000]);
  for (const [kind, qty] of [["receive", 0], ["receive", -5], ["count", null], ["receive", 1.234], ["sale", 5], ["receive", "NaN"]]) await assert.rejects(move(U.owner, kind, qty), /invalid_qty/, `${kind} ${qty}`);
  await assert.rejects(move(U.owner, "transfer", 1, { to: X.b1 }), /invalid_branch/);
  await assert.rejects(move(U.owner, "transfer", 1, { to: X.b3 }), /invalid_branch/);
  await assert.rejects(move(U.owner, "receive", 1, { item: foreign }), /not_allowed/);
  await assert.rejects(move(U.otherOwner, "receive", 1), /not_allowed/);

  // المكونات: أساس، ونوع يزيد، وإضافة تستبدل
  const drink = (await as(U.owner, "insert into services (org_id, name, price, sizes, extras) values ($1, 'لاتيه المخزون', 1500, $2, $3) returning id",
    [X.org, JSON.stringify([{ name: "وسط", price: 0 }, { name: "كبير", price: 300 }]), JSON.stringify([{ name: "شوفان", price: 200 }])]))[0].id;
  const recipe = (u, lines, service = drink) => as(u, "select set_recipe($1, $2)", [service, JSON.stringify(lines)]);
  const lines = [
    { choice: "", item_id: milk, qty: 200 }, { choice: "", item_id: cup, qty: 1 }, { choice: "كبير", item_id: milk, qty: 100 },
    { choice: "شوفان", item_id: oat, qty: 250 }, { choice: "شوفان", item_id: milk, qty: -999 },
  ];
  await recipe(U.owner, lines);
  await assert.rejects(recipe(U.cashier1, []), /not_allowed/);
  await assert.rejects(recipe(U.otherOwner, []), /not_allowed/);
  await assert.rejects(recipe(U.owner, [{ item_id: foreign, qty: 1 }]), /foreign key/);
  await assert.rejects(recipe(U.owner, [{ item_id: milk, qty: -1 }]), /check constraint/);
  assert.equal((await as(U.owner, "select * from service_recipes")).length, 5); // الغلط ما مسح القديم
  assert.equal((await as(U.cashier1, "select * from service_recipes")).length, 0);

  await grant(all); // الكاشير بدون صلاحية المخزون، وبيعه ينقصه مع ذلك
  const items = [{ service_id: drink, qty: 2, size: "كبير" }, { service_id: drink, qty: 1, size: "وسط", extras: ["شوفان"] }];
  const saleKey = randomUUID();
  const sale = await sell(U.cashier1, { items, total: 1800 * 2 + 1700, key: saleKey });
  await sell(U.cashier1, { items, total: 1800 * 2 + 1700, key: saleKey });
  assert.deepEqual([await level(), await level(oat), await level(cup)], [2400, -250, -3]); // ما يوقف البيع لو خلص
  await sell(U.cashier1); // بدون مكونات
  assert.equal(await level(), 2400);
  for (const t of ["stock_items", "stock_levels", "stock_moves"]) assert.equal((await as(U.cashier1, `select * from ${t}`)).length, 0, t);
  await assert.rejects(move(U.cashier1, "receive", 1), /not_allowed/);
  await cancel(U.cashier1, sale.id);
  assert.deepEqual([await level(), await level(oat), await level(cup)], [3000, 0, 0]);

  // صاحب الصلاحية: فرعه فقط، وبدون نقل
  await grant([...all, "stock"]);
  await move(U.cashier1, "count", 10, { item: cup });
  assert.equal(await level(cup), 10);
  await assert.rejects(move(U.cashier1, "receive", 1, { branch: X.b2 }), /not_allowed/);
  await assert.rejects(move(U.cashier1, "transfer", 1, { to: X.b2 }), /not_allowed/);
  assert.ok((await as(U.cashier1, "select branch_id from stock_moves")).every((m) => m.branch_id === X.b1));
  assert.ok((await as(U.cashier1, "select branch_id from stock_levels")).every((m) => m.branch_id === X.b1));
  assert.equal((await as(U.otherOwner, "select * from stock_items")).length, 1);
  for (const sql of ["insert into stock_moves (org_id) values (null)", "update stock_moves set qty = 1", "delete from stock_moves", "update stock_levels set qty = 1", "delete from service_recipes", "delete from stock_items"])
    await assert.rejects(as(U.owner, sql), denied, sql);
  await assert.rejects(as(null, "select * from stock_items", [], "anon"), denied);
  // الرصيد يساوي مجموع حركاته دائماً
  assert.equal((await admin("select count(*)::int n from stock_levels l where qty <> (select sum(qty) from stock_moves m where m.item_id = l.item_id and m.branch_id = l.branch_id)"))[0].n, 0);
  // الصنف الموقوف ما ينقص
  await as(U.owner, "update stock_items set active = false where id = $1", [cup]);
  await sell(U.owner, { items: [{ service_id: drink, qty: 1, size: "وسط" }], total: 1500 });
  assert.deepEqual([await level(cup), await level()], [10, 2800]);
  await grant(all);
  X.milk = milk;
  X.drink = drink;
});

test("الصور: المالك فقط يغيّرها، والقديمة تنحذف", async () => {
  const set = (u, kind, id, image) => as(u, "select set_photo($1, $2, $3)", [kind, id, image]);
  const jpg = "data:image/jpeg;base64,/9j/AAAA";
  const photo = async (table, id) => (await admin(`select photo_id from ${table} where id = $1`, [id]))[0].photo_id;
  const get = async (id) => (await as(null, "select get_photo($1) p", [id], "anon"))[0].p;
  for (const u of [U.cashier1, U.otherOwner]) await assert.rejects(set(u, "service", X.drink, jpg), /not_allowed/);
  await assert.rejects(set(U.owner, "org", X.drink, jpg), /not_allowed/);
  await assert.rejects(set(U.owner, "service", X.drink, "data:image/svg+xml;base64,AAAA"), /check constraint/);
  await set(U.owner, "service", X.drink, jpg);
  await set(U.owner, "item", X.milk, jpg);
  const first = await photo("services", X.drink);
  assert.equal(await get(first), jpg);
  await set(U.owner, "service", X.drink, "data:image/png;base64,iVBORw0KGgo=");
  assert.equal(await get(first), null);
  await set(U.owner, "service", X.drink, null);
  assert.equal(await photo("services", X.drink), null);
  assert.equal((await admin("select count(*)::int n from photos"))[0].n, 1);
  await assert.rejects(as(U.owner, "select * from photos"), denied);
  await assert.rejects(as(U.owner, "update services set photo_id = null"), denied);
});

test("المنيو: مقفل حتى يتفعّل، وبأسعار الفرع، وبدون بيانات داخلية", async () => {
  await db.exec(read("../../supabase/migrations/20261231100000_menu.sql"));
  const link = async (b) => (await admin("select menu_id from branches where id = $1", [b]))[0].menu_id;
  const open = async (id) => (await as(null, "select public_menu($1) m", [id], "anon"))[0].m;
  const [one, two] = [await link(X.b1), await link(X.b2)];
  assert.equal(await open(one), null);
  assert.equal((await as(U.cashier1, "update organizations set menu_on = true")).affected, 0);
  await as(U.owner, "update organizations set menu_on = true");
  await as(U.owner, "update services set description = 'إسبريسو وحليب' where id = $1", [X.drink]);
  await as(U.owner, "insert into branch_service_prices (org_id, service_id, branch_id, price) values ($1, $2, $3, 1700)", [X.org, X.drink, X.b2]);
  const price = async (id) => (await open(id)).items.find((i) => i.id === X.drink).price;
  assert.deepEqual([await price(one), await price(two)], [1500, 1700]);
  const menu = await open(one);
  assert.equal(menu.items.length, (await admin("select count(*)::int n from services where org_id = $1 and active", [X.org]))[0].n);
  for (const hidden of ["org_id", "qty", "next_receipt", X.org, X.b1]) assert.ok(!JSON.stringify(menu).includes(hidden), hidden);
  await as(U.owner, "update services set active = false where id = $1", [X.drink]);
  assert.ok(!(await open(one)).items.some((i) => i.id === X.drink));
  await as(U.owner, "update branches set active = false where id = $1", [X.b2]);
  assert.equal(await open(two), null);
  await as(U.owner, "update branches set active = true where id = $1", [X.b2]);
  assert.equal(await open(await link(X.b3)), null); // منشأة ثانية ما فعّلته
  assert.equal(await open(randomUUID()), null);
});

test("التحضير: يدخل مع البيع إذا كان مفعّلاً، والباريستا يشوف فرعه بدون أسعار", async () => {
  const setPerms = (list, who = U.cashier1) => as(U.owner, "update profiles set permissions = $1 where user_id = $2", [list, who]);
  const file = "../../supabase/migrations/20270101000000_prep.sql";
  const supervisor = ["sell", "void", "void_any", "discount", "report", "expenses", "stock"];
  await setPerms(supervisor);
  await db.exec(read(file)); // إعادة التشغيل ما تغيّر صلاحيات أحد
  assert.deepEqual((await admin("select permissions from profiles where user_id = $1", [U.cashier1]))[0].permissions, supervisor);
  const queue = (u, b = X.b1) => as(u, "select prep_queue($1) q", [b]).then((r) => r[0].q);
  const set = (u, id, ready = true) => as(u, "select set_prep($1, $2)", [id, ready]);

  await sell(U.cashier1); // الشاشة موقوفة
  assert.deepEqual(await queue(U.owner), { waiting: [], ready: [] });
  assert.equal((await as(U.cashier1, "update organizations set prep_on = true")).affected, 0);
  await as(U.owner, "update organizations set prep_on = true");
  const key = randomUUID();
  const one = await sell(U.cashier1, { key });
  await sell(U.cashier1, { key }); // انقطع النت وانعاد الطلب
  const two = await sell(U.cashier1, { items: [{ service_id: X.cut, qty: 2 }], total: 8000 });

  await assert.rejects(queue(U.cashier1), /not_allowed/); // يبيع وما له صلاحية التحضير
  await setPerms(["prep"]);
  const q = await queue(U.cashier1);
  assert.deepEqual(q.waiting.map((o) => o.id), [one.id, two.id]);
  assert.deepEqual([q.waiting[1].items[0].qty, q.waiting[1].order_no, q.waiting[1].minutes, q.waiting[1].voided], [2, two.order_no, 0, false]);
  for (const secret of ["price", "total", "payment", "customer"]) assert.ok(!JSON.stringify(q).includes(secret), secret);
  assert.ok((await as(U.cashier1, "select cashier_id from sales")).every((r) => r.cashier_id === U.cashier1)); // عملياته السابقة هو فقط
  await assert.rejects(sell(U.cashier1), /not_allowed/);

  await set(U.cashier1, one.id);
  await set(U.cashier1, one.id); // ضغطتين
  assert.deepEqual([(await queue(U.owner)).waiting.length, (await queue(U.owner)).ready], [1, [{ id: one.id, order_no: one.order_no }]]);
  await set(U.owner, one.id, false);
  assert.deepEqual((await queue(U.owner)).waiting.map((o) => o.id), [one.id, two.id]); // يرجع لمكانه
  await cancel(U.owner, two.id);
  assert.equal((await queue(U.cashier1)).waiting[1].voided, true);
  await set(U.cashier1, two.id);
  assert.deepEqual([(await queue(U.cashier1)).waiting.length, (await queue(U.cashier1)).ready.length], [1, 0]);

  // الفروع والمنشآت مفصولة
  for (const [u, b] of [[U.cashier1, X.b2], [U.cashier1, X.b3], [U.owner, X.b3], [U.otherOwner, X.b1], [U.owner, randomUUID()], [U.stopped, X.b1]]) await assert.rejects(queue(u, b), /not_allowed/);
  await assert.rejects(set(U.otherOwner, one.id), /not_allowed/);
  await assert.rejects(set(U.owner, randomUUID()), /not_allowed/);
  await assert.rejects(set(U.owner, one.id, null), /not_allowed/);
  await assert.rejects(as(null, "select prep_queue($1)", [X.b1], "anon"), denied);
  for (const sql of ["select * from prep_orders", "delete from prep_orders", "update prep_orders set ready_at = now()"]) await assert.rejects(as(U.owner, sql), denied);
  await admin("update prep_orders set created_at = now() - interval '13 hours' where sale_id = $1", [one.id]);
  assert.equal((await queue(U.owner)).waiting.length, 0); // طلبات أمس ما تتراكم
});

test("JAZA HQ: كل موظف إدارة بصلاحياته، والمنشآت ما توصل لها، وكل عملية مسجلة", async () => {
  await db.exec(read("../../supabase/migrations/20270101100000_hq.sql"));
  const me = (u) => as(u, "select hq_me() m").then((r) => r[0].m);
  const data = (u) => as(u, "select hq_data() d").then((r) => r[0].d);
  const login = async (n) => (await admin("insert into auth.users (email) values ($1) returning id", [`${n}@jaza.test`]))[0].id;
  const [support, billing, former] = [await login("support"), await login("billing"), await login("former")];
  const save = (u, id, perms, active = true) => as(u, "select save_hq_member($1, 'موظف', $2, $3)", [id, perms, active]);
  await save(U.owner, support, ["support"]);
  await save(U.owner, billing, ["billing"]);
  await save(U.owner, former, ["billing", "support", "subscribers"], false);
  for (const u of [support, U.otherOwner, U.cashier1]) await assert.rejects(save(u, support, ["billing"]), /not_allowed/);
  await assert.rejects(save(U.owner, U.otherOwner, ["billing"]), /not_allowed/); // حساب منشأة ما يصير من الإدارة
  await assert.rejects(save(U.owner, support, ["owner"]), /check constraint/);

  assert.equal((await me(U.owner)).owner, true);
  assert.deepEqual([(await me(support)).owner, (await me(support)).permissions], [false, ["support"]]);
  for (const u of [U.otherOwner, U.cashier1, U.stranger, former]) {
    assert.equal(await me(u), null);
    await assert.rejects(data(u), /not_allowed/);
  }
  await assert.rejects(as(null, "select hq_data()", [], "anon"), denied);

  const pay = (u, o = {}) => as(u, "select record_payment($1, $2, '2027-01-01', 1, $3, '', $4)", [o.org ?? X.org2, o.amount ?? 9900, o.until ?? "2030-01-01", o.key ?? randomUUID()]);
  const org = async () => (await admin("select trial_last_day::text d, subscribed, suspended from organizations where id = $1", [X.org2]))[0];
  await admin("update organizations set suspended = true where id = $1", [X.org2]);
  const key = randomUUID();
  await pay(billing, { key });
  await admin("update organizations set trial_last_day = '2030-02-02' where id = $1", [X.org2]);
  await pay(billing, { key }); // إعادة نفس الدفعة ما تغيّر شي
  assert.deepEqual(await org(), { d: "2030-02-02", subscribed: true, suspended: false });
  for (const u of [support, U.otherOwner, former]) await assert.rejects(pay(u), /not_allowed/);
  await assert.rejects(pay(billing, { org: X.org }), /subscriber_not_found/); // منشأة مالك النظام
  await assert.rejects(pay(billing, { amount: 0 }), /check constraint/);
  const set = (u, off) => as(u, "select set_subscriber($1, '2030-03-03', $2)", [X.org2, off]);
  await assert.rejects(set(support, true), /not_allowed/);
  await set(billing, false);
  const info = (u) => as(u, "select save_subscriber_info($1, '966512345678', 'يفضّل العصر')", [X.org2]);
  await assert.rejects(info(billing), /not_allowed/);
  await info(U.owner);

  // المشاكل
  const open = (u, message = "الطابعة ما تشتغل", k = randomUUID()) => as(u, "select open_ticket('problem', $1, $2)", [message, k]);
  const k = randomUUID();
  await open(U.otherOwner, undefined, k);
  await open(U.otherOwner, undefined, k);
  await assert.rejects(open(U.cashier1), /not_allowed/);
  await assert.rejects(open(U.otherOwner, "  ا "), /check constraint/);
  const mine = await as(U.otherOwner, "select * from support_tickets");
  assert.equal(mine.length, 1);
  assert.equal((await as(U.owner, "select * from support_tickets")).length, 0); // كل منشأة تشوف رسائلها فقط
  for (const sql of ["update support_tickets set reply = 'x'", "delete from support_tickets"]) await assert.rejects(as(U.otherOwner, sql), denied);
  const answer = (u) => as(u, "select answer_ticket($1, 'حدّث التطبيق', true)", [mine[0].id]);
  for (const u of [billing, U.otherOwner]) await assert.rejects(answer(u), /not_allowed/);
  await answer(support);
  assert.deepEqual((({ reply, closed }) => ({ reply, closed }))((await as(U.otherOwner, "select * from support_tickets"))[0]), { reply: "حدّث التطبيق", closed: true });
  for (let i = 0; i < 10; i++) await open(U.otherOwner);
  await assert.rejects(open(U.otherOwner), /too_many_tickets/);

  // كل واحد يوصله اللي يخصه، وما أحد يشوف مبالغ المبيعات
  const [s, b, o] = [await data(support), await data(billing), await data(U.owner)];
  assert.deepEqual([s, b, o].map((d) => [d.payments.length, d.tickets.length, d.members.length, d.log.length > 0]), [[0, 11, 0, false], [1, 0, 0, false], [1, 11, 3, true]]);
  const row = o.subscribers.find((x) => x.id === X.org2);
  assert.deepEqual([row.phone, row.note, row.subscribed], ["966512345678", "يفضّل العصر", true]);
  assert.ok(!o.subscribers.some((x) => x.id === X.org) && !JSON.stringify(o.subscribers).includes("total"));
  for (const u of [support, billing]) for (const t of ["sales", "organizations", "profiles", "expenses"]) assert.equal((await as(u, `select * from ${t}`)).length, 0, t);

  await as(billing, "select void_payment($1)", [o.payments[0].id]);
  await as(billing, "select void_payment($1)", [o.payments[0].id]);
  assert.equal((await org()).subscribed, false);
  await assert.rejects(as(support, "select void_payment($1)", [o.payments[0].id]), /not_allowed/);
  await as(U.owner, "select log_password_change($1)", [U.otherOwner]);
  for (const [u, who] of [[U.owner, U.cashier1], [billing, U.otherOwner]]) await assert.rejects(as(u, "select log_password_change($1)", [who]), /not_allowed/);
  const actions = (await data(U.owner)).log.map((l) => l.action).join("\n");
  for (const a of ["سجّل دفعة 99.00 ريال", "ألغى دفعة", "غيّر آخر يوم من 2030-02-02 إلى 2030-03-03", "أغلق مشكلة", "غيّر كلمة المرور", "عدّل جوال"]) assert.equal(actions.split(a).length, 2, a);
  await assert.rejects(as(U.owner, "delete from private.hq_log"), denied);
  await save(U.owner, support, ["support"], false); // الإيقاف يسري فوراً
  await assert.rejects(data(support), /not_allowed/);
});

test("التسويق بالعمولة: العمولة من الدفعات الفعلية، والمسوّق يشوف أرقامه فقط", async () => {
  await db.exec(read("../../supabase/migrations/20270102000000_marketers.sql"));
  const login = async (n, perms) => {
    const id = (await admin("insert into auth.users (email) values ($1) returning id", [`${n}@jaza.test`]))[0].id;
    await as(U.owner, "select save_hq_member($1, $2, $3, true)", [id, n, perms]);
    return id;
  };
  const [marketing, billing] = [await login("mkt", ["marketing"]), await login("bill2", ["billing"])];
  const save = (u, o = {}) => as(u, "select save_marketer($1, 'أحمد', null, $2, $3, $4, $5) id", [o.id ?? null, o.code ?? "ahmed", o.percent ?? 20, o.every ?? false, o.active ?? true]).then((r) => r[0].id);
  const first = await save(marketing);
  const every = await save(marketing, { code: "sara1", percent: 15, every: true });
  await assert.rejects(save(marketing), /unique/);
  for (const bad of [{ code: "AB C" }, { code: "zzz", percent: 0 }, { code: "zzz", percent: 101 }]) await assert.rejects(save(marketing, bad), /check constraint/);
  for (const u of [billing, U.otherOwner, U.cashier1]) await assert.rejects(save(u, { code: "hack" }), /not_allowed/);

  const org = async (name) => {
    const id = (await admin("insert into auth.users (email) values ($1) returning id", [`${name}@shop.test`]))[0].id;
    return (await as(null, "select finish_signup($1, $2, 'مالك', '966500000001') id", [id, name], "service_role"))[0].id;
  };
  const attach = (o, code, role = "service_role") => as(null, "select attach_referral($1, $2) ok", [o, code], role).then((r) => r[0].ok);
  const [a, b] = [await org("محل أ"), await org("محل ب")];
  assert.deepEqual([await attach(a, " AHMED "), await attach(a, "sara1"), await attach(b, "nobody"), await attach(b, "sara1")], [true, false, false, true]);
  await assert.rejects(attach(a, "ahmed", "authenticated"), denied);

  const pay = (o, amount) => as(billing, "select record_payment($1, $2, '2027-01-01', 1, '2027-02-01', '', $3)", [o, amount, randomUUID()]);
  const token = async (id) => (await admin("select token from private.marketers where id = $1", [id]))[0].token;
  const page = async (id) => (await as(null, "select public_marketer($1) p", [await token(id)], "anon"))[0].p;
  const nums = async (id) => (({ joined, paying, earned, paid }) => [joined, paying, earned, paid])(await page(id));
  await pay(a, 9900);
  await pay(a, 9900); // الثانية بدون عمولة: أول دفعة فقط
  await pay(b, 9900);
  await pay(b, 10010);
  assert.deepEqual([await nums(first), await nums(every)], [[1, 1, 1980, 0], [1, 1, 1485 + 1502, 0]]);
  await save(marketing, { id: every, code: "sara1", percent: 50, every: true });
  assert.equal((await nums(every))[2], 2987); // النسبة الجديدة ما تغيّر القديم

  const payout = (u, amount, k = randomUUID()) => as(u, "select pay_marketer($1, $2, '2027-01-02', '', $3)", [every, amount, k]);
  const k = randomUUID();
  await payout(billing, 2000, k);
  await payout(billing, 2000, k);
  await assert.rejects(payout(billing, 988), /more_than_due/);
  await assert.rejects(payout(marketing, 100), /not_allowed/);
  await payout(billing, 987);
  assert.deepEqual((await nums(every)).slice(2), [2987, 2987]);
  const payments = (await as(billing, "select hq_data() d"))[0].d.payments.filter((p) => p.org_id === b);
  await as(billing, "select void_payment($1)", [payments.find((p) => p.amount === 9900).id]);
  assert.deepEqual((await nums(every)).slice(2), [1502, 2987]); // الدفعة الملغاة تخصم من الجاي
  const data = (await as(marketing, "select hq_marketing() d"))[0].d;
  await as(billing, "select void_payout($1)", [data.payouts.find((p) => p.amount === 2000).id]);
  assert.deepEqual((await nums(every)).slice(2), [1502, 987]);

  await as(marketing, "select set_referral($1, $2)", [a, every]);
  await as(marketing, "select set_referral($1, null)", [b]);
  assert.deepEqual([(await nums(first)).slice(0, 3), (await nums(every))[0]], [[0, 0, 1980], 1]); // عمولته السابقة محفوظة
  await assert.rejects(as(billing, "select set_referral($1, null)", [a]), /not_allowed/);
  await save(marketing, { id: first, active: false });
  assert.equal(await attach(b, "ahmed"), false);

  // صفحة المسوّق ما فيها أسماء، والموظف ما يشوف الدخل
  assert.ok(!JSON.stringify(await page(every)).includes("محل"));
  assert.equal((await as(null, "select public_marketer($1) p", [randomUUID()], "anon"))[0].p, null);
  assert.equal((await as(marketing, "select hq_data() d"))[0].d.payments.length, 0);
  for (const u of [billing, U.otherOwner]) await assert.rejects(as(u, "select hq_marketing()"), /not_allowed/);
  await assert.rejects(as(null, "select hq_marketing()", [], "anon"), denied);
});

test("الولاء بالنقاط: كسب واستبدال وانتهاء وإلغاء وتعديل بسبب، بدون تداخل المنشآت", async () => {
  const file = read("../../supabase/migrations/20270103000000_points.sql");
  await db.exec(file);
  await db.exec(file);
  await admin("update profiles set active = true, permissions = '{sell,void,discount,report,expenses}' where user_id in ($1, $2)", [U.cashier1, U.cashier2]); // غيّرتها اختبارات سابقة
  const phone = "966501119999";
  const set = (sql) => as(U.owner, `update organizations set ${sql} where id = $1`, [X.org]);
  const buy = (o = {}) =>
    as(o.user ?? U.cashier1, "select * from create_sale($1, $2, 'cash', $3, $4, $5, $6, $7)", [
      o.branch ?? X.b1, o.barber ?? X.barber1, JSON.stringify([{ service_id: X.cut, qty: o.qty ?? 1 }]), o.total ?? 4000, o.key ?? randomUUID(), 0,
      JSON.stringify({ phone, ...o.customer }),
    ]).then((r) => r[0]);
  const card = async (u = U.cashier1) => (await as(u, "select customer_card($1) c", [phone]))[0].c;
  const points = async () => (await card()).points;

  await set("loyalty_every = 2, loyalty_value = 3000, loyalty_points_per = 0");
  await buy();
  assert.equal((await card()).points, undefined); // نظام الأختام ما يتغيّر شكله
  await assert.rejects(set("loyalty_points_per = 1000"), /check constraint/); // نظام واحد فقط
  await assert.rejects(set("loyalty_every = 0, loyalty_points_per = 50"), /check constraint/);
  await set("loyalty_every = 0, loyalty_points_per = 1000, loyalty_months = 6");
  assert.equal(await points(), 0);

  // المكافآت للمالك فقط، وكل منشأة لحالها
  const reward = (u, org, name, p, v) => as(u, "insert into loyalty_rewards (org_id, name, points, value) values ($1, $2, $3, $4) returning id", [org, name, p, v]).then((r) => r[0].id);
  const small = await reward(U.owner, X.org, "ذقن مجاني", 5, 2000);
  const big = await reward(U.owner, X.org, "قص مجاني", 8, 9000);
  const theirs = await reward(U.otherOwner, X.org2, "غيرهم", 1, 2000);
  await assert.rejects(reward(U.cashier1, X.org, "x", 1, 100), /row-level security/);
  await assert.rejects(reward(U.otherOwner, X.org, "x", 1, 100), /row-level security/);
  await assert.rejects(reward(U.owner, X.org, "x", 0, 100), /check constraint/);
  assert.equal((await as(U.otherOwner, "select * from loyalty_rewards")).length, 1);
  await assert.rejects(as(null, "select * from loyalty_rewards", [], "anon"), denied);

  const key = randomUUID();
  const first = await buy({ key });
  await buy({ key }); // إعادة الإرسال ما تكرر النقاط
  assert.deepEqual([first.points, await points()], [4, 4]);
  const second = await buy({ user: U.cashier2, branch: X.b2, barber: X.barber2, total: 5000 });
  const c = await card();
  assert.deepEqual([c.points, c.per, c.expiring, c.rewards.map((r) => r.name)], [9, 1000, 9, ["ذقن مجاني", "قص مجاني"]]);
  const shown = (await as(null, "select public_card($1) c", [c.token], "anon"))[0].c;
  assert.deepEqual([shown.points, shown.phone, shown.rewards.length, shown.color], [9, undefined, 2, ""]);
  await set("card_color = '#2c4a49'");
  assert.equal((await as(null, "select public_card($1) c", [c.token], "anon"))[0].c.color, "#2c4a49");
  await assert.rejects(set("card_color = 'red;}'"), /check constraint/);
  assert.equal((await as(U.cashier1, "update organizations set card_color = '#000000' where id = $1", [X.org])).affected, 0);

  for (const customer of [{ reward: theirs }, { reward: randomUUID() }, { reward: "x" }, { redeem: true }]) await assert.rejects(buy({ total: 2000, customer }), /reward_unavailable/);
  await assert.rejects(buy({ customer: { reward: 5 } }), /invalid_customer/);
  await assert.rejects(buy({ customer: { reward: small } }), /price_changed/);
  const used = await buy({ total: 2000, customer: { reward: small } });
  assert.deepEqual([used.reward, used.points_used, used.points, used.reward_name, used.stamps_used], [2000, 5, 2, "ذقن مجاني", 0]);
  assert.equal(await points(), 6);
  await assert.rejects(buy({ total: 0, customer: { reward: big } }), /reward_unavailable/);

  // إلغاء الكسب بعد ما انصرف: يبقى الناقص عليه، وإلغاء الاستبدال يرجّع نقاطه
  await cancel(U.owner, second.id); // كسب 4+2، صرف 5 → 1 باقي عليه ينخصم من كسب 2
  assert.equal(await points(), 1);
  await cancel(U.owner, used.id);
  assert.equal(await points(), 4);

  // الانتهاء: الأقرب انتهاءً ينصرف أول، والمنتهي ما ينصرف
  const today = (await admin("select private.business_day($1, now())::text d", [X.org]))[0].d;
  await admin("alter table sales disable trigger user"); // العملية ما تتعدل، فنوقف الحماية عشان نمشّي الوقت
  const age = (id, days) => admin("update sales set points_expire = $2::date + $3::int, created_at = created_at - interval '1 hour' where id = $1", [id, today, days]);
  await buy(); // 8
  await age(first.id, 0);
  assert.deepEqual([(await card()).points, (await card()).expiring, (await card()).expires], [8, 4, today]); // آخر يوم محسوب له
  await buy({ total: 2000, customer: { reward: small } }); // يصرف 4 القريبة و1 من البعيدة، ويكسب 2
  assert.equal(await points(), 5);
  await age(first.id, -1);
  await admin("update sales set business_day = business_day - 10, created_at = created_at - interval '1 day' where id = $1", [first.id]);
  await admin("alter table sales enable trigger user");
  assert.equal(await points(), 1); // صارت منتهية قبل الاستبدال، فانصرفت 4 البعيدة وبقي 1 انخصم من كسب 2

  // تعديل المالك
  const id = (await admin("select id from customers where phone = $1", [phone]))[0].id;
  const adjust = (u, n, reason = "تعويض", k = randomUUID()) => as(u, "select adjust_points($1, $2, $3, $4)", [id, n, reason, k]);
  await assert.rejects(adjust(U.cashier1, 5), /not_allowed/);
  await assert.rejects(adjust(U.otherOwner, 5), /customer_not_found/);
  await assert.rejects(adjust(U.owner, -2), /points_short/);
  for (const [n, reason] of [[0, "سبب"], [5, " "], [100001, "سبب"]]) await assert.rejects(adjust(U.owner, n, reason), /check constraint/);
  const k = randomUUID();
  await adjust(U.owner, 10, "تعويض عن تأخير", k);
  await adjust(U.owner, 10, "تعويض عن تأخير", k);
  await adjust(U.owner, -3);
  assert.equal(await points(), 8);
  for (const u of [U.owner, U.cashier1]) await assert.rejects(as(u, "select * from point_changes"), denied);

  const history = (u) => as(u, "select customer_history($1) h", [id]).then((r) => r[0].h);
  const h = await history(U.owner);
  assert.equal(h.expired, 4);
  assert.deepEqual([h.history[0].used, h.history[1].reason, h.history.filter((x) => x.voided).length, h.history.some((x) => x.reward === "ذقن مجاني" && x.who)], [3, "تعويض عن تأخير", 2, true]);
  assert.equal(await history(U.otherOwner), null);
  await assert.rejects(history(U.cashier1), /not_allowed/);
  assert.equal((await as(U.owner, "select * from list_customers($1)", ["50111999"]))[0].stamps, 8);

  await as(U.owner, "update loyalty_rewards set active = false where id = $1", [small]);
  await assert.rejects(buy({ total: 2000, customer: { reward: small } }), /reward_unavailable/);
  assert.equal((await buy({ total: 0, customer: { reward: big } })).total, 0); // المكافأة تغطي المبلغ كله
  assert.equal(await points(), 0);

  // الرجوع للأختام: ختمه القديم محفوظ
  await set("loyalty_points_per = 0, loyalty_every = 2, loyalty_value = 3000");
  assert.equal((await card()).stamps, 1);
  await set("loyalty_every = 0");
  await assert.rejects(buy(), /loyalty_off/);
});

test("التذاكر: كل واحد تذاكره، والمحادثة والصور معزولة، والأولوية والمسؤول والتقييم", async () => {
  // رسائل قديمة مع ردها تنتقل للمحادثة، وإعادة الملف ما تكررها
  const sql = read("../../supabase/migrations/20270104000000_tickets.sql");
  await db.exec(sql);
  await db.exec(sql);
  const old = (await admin("select * from support_tickets where reply <> ''"))[0];
  assert.deepEqual((await admin("select from_support, body from support_messages where ticket_id = $1 order by created_at", [old.id])).map((m) => [m.from_support, m.body]), [[false, "الطابعة ما تشتغل"], [true, "حدّث التطبيق"]]);
  assert.equal(old.answered, true);
  await admin("update support_tickets set closed = true");

  const login = async (n) => (await admin("insert into auth.users (email) values ($1) returning id", [`${n}@jaza.test`]))[0].id;
  const [agent, billing] = [await login("agent2"), await login("billing2")];
  await as(U.owner, "select save_hq_member($1, 'ريم', $2, true)", [agent, ["support"]]);
  await as(U.owner, "select save_hq_member($1, 'مالية', $2, true)", [billing, ["billing"]]);

  const image = "data:image/png;base64,iVBORw0KGgo=";
  const open = (u, o = {}) => as(u, "select open_support($1, $2, $3, $4, $5) id", [o.kind ?? "problem", o.message ?? "الكاشير ما يحفظ", o.stopped ?? false, o.image ?? null, o.key ?? randomUUID()]).then((r) => r[0].id);
  const key = randomUUID();
  const id = await open(U.cashier1, { stopped: true, image, key });
  assert.equal(await open(U.cashier1, { key }), id);
  await assert.rejects(open(U.stranger), /not_allowed/);
  await assert.rejects(open(null), /.*/);
  await assert.rejects(open(U.cashier1, { image: "data:text/html;base64,AAAA" }), /check constraint/);
  await assert.rejects(open(U.cashier1, { message: " ا " }), /check constraint/);

  // من يشوف
  const tickets = (u) => as(u, "select * from support_tickets where id = $1", [id]);
  const messages = (u) => as(u, "select id, from_support, user_name, body, has_image from support_messages where ticket_id = $1 order by created_at", [id]);
  const picture = (await messages(U.owner))[0].id;
  const see = (u) => as(u, "select support_image($1) i", [picture]).then((r) => r[0].i);
  for (const u of [U.cashier1, U.owner]) {
    assert.deepEqual([(await tickets(u)).length, (await messages(u)).length, await see(u)], [1, 1, image]);
  }
  assert.equal(await see(agent), image);
  for (const u of [U.cashier2, U.otherOwner, billing]) assert.deepEqual([(await tickets(u)).length, (await messages(u)).length, await see(u)], [0, 0, null]);
  assert.equal((await tickets(U.owner))[0].priority, "critical");
  for (const q of ["select user_id from support_messages", "select * from support_images", "update support_messages set body = 'x'", "delete from support_messages", "update support_tickets set priority = 'low'"])
    await assert.rejects(as(U.owner, q), denied, q);
  await assert.rejects(as(null, "select support_image($1)", [picture], "anon"), denied);

  // الدعم يرد: يصير هو المسؤول، واسمه ما يوصل المشترك
  const save = (u, o = {}) => as(u, "select hq_save_ticket($1, $2, $3, $4, $5, $6, $7)", [o.id ?? id, o.body ?? "", o.image ?? null, o.priority ?? "critical", o.assignee ?? null, o.closed ?? false, o.key ?? randomUUID()]);
  for (const u of [billing, U.otherOwner, U.cashier1]) {
    await assert.rejects(save(u, { body: "رد" }), /not_allowed/);
    await assert.rejects(as(u, "select hq_ticket($1)", [id]), /not_allowed/);
    assert.deepEqual((await as(u, "select hq_tickets() t"))[0].t, []);
  }
  const k = randomUUID();
  await save(agent, { body: "حدّث الصفحة", key: k });
  await save(agent, { body: "حدّث الصفحة", key: k, priority: "low" });
  const hq = async () => (await as(agent, "select hq_ticket($1) t", [id]))[0].t;
  let h = await hq();
  assert.deepEqual([h.ticket.assignee_name, h.ticket.answered, h.ticket.priority, h.messages.length, h.messages[1].user_name], ["ريم", true, "critical", 2, "ريم"]);
  assert.ok(h.team.some((t) => t.id === U.owner) && !h.team.some((t) => t.id === billing));
  assert.equal((await messages(U.cashier1))[1].user_name, "دعم جازة");
  await assert.rejects(save(agent, { assignee: billing }), /invalid_assignee/);
  await assert.rejects(save(agent, { priority: "x" }), /check constraint/);
  await save(agent, { assignee: U.owner, priority: "high", closed: true });
  h = await hq();
  assert.deepEqual([h.ticket.assignee, h.ticket.priority, h.ticket.closed], [U.owner, "high", true]);

  // المشترك يقيّم، ورده يفتحها من جديد
  const rate = (u, n) => as(u, "select rate_support($1, $2, 'سريع')", [id, n]);
  for (const u of [U.cashier2, U.otherOwner]) {
    await assert.rejects(rate(u, 5), /ticket_not_found/);
    await assert.rejects(as(u, "select reply_support($1, 'رد', null, $2)", [id, randomUUID()]), /ticket_not_found/);
  }
  for (const n of [0, 6]) await assert.rejects(rate(U.cashier1, n), /check constraint/);
  await rate(U.cashier1, 4);
  assert.deepEqual([(await hq()).ticket.rating, (await hq()).ticket.rating_note], [4, "سريع"]);
  await as(U.owner, "select reply_support($1, 'رجعت المشكلة', null, $2)", [id, randomUUID()]);
  assert.deepEqual((({ closed, answered, rating }) => [closed, answered, rating])((await tickets(U.owner))[0]), [false, false, null]);
  await assert.rejects(as(U.owner, "select reply_support($1, ' ', null, $2)", [id, randomUUID()]), /check constraint/);

  const actions = (await as(U.owner, "select hq_data() d"))[0].d.log.map((l) => l.action);
  const no = (await tickets(U.owner))[0].no;
  for (const a of [`رد على التذكرة ${no}`, `غيّر أولوية التذكرة ${no} إلى عالية`, `أغلق التذكرة ${no}`]) assert.equal(actions.filter((x) => x === a).length, 1, a);

  // الحدود
  for (let i = 0; i < 9; i++) await open(U.cashier1);
  await assert.rejects(open(U.cashier1), /too_many_tickets/);
  await admin("update support_messages set has_image = true where ticket_id in (select id from support_tickets where org_id = $1)", [X.org]);
  await admin("insert into support_messages (ticket_id, from_support, user_name, body, has_image, request_id) select $1, false, 'x', 'x', true, gen_random_uuid() from generate_series(1, 30)", [id]);
  await assert.rejects(as(U.owner, "select reply_support($1, 'رد', null, $2)", [id, randomUUID()]), /too_many_messages/);
  await as(U.owner, "select save_hq_member($1, 'ريم', $2, false)", [agent, ["support"]]); // الإيقاف يسري فوراً
  await assert.rejects(hq(), /not_allowed/);
});

test("الإشعارات: أجهزة الإدارة فقط، وكل واحد حسب صلاحيته، والمفاتيح للخادم وحده", async () => {
  await db.exec(read("../../supabase/migrations/20270105000000_push.sql"));
  const login = async (n) => (await admin("insert into auth.users (email) values ($1) returning id", [`${n}@jaza.test`]))[0].id;
  const [agent, seller] = [await login("agent3"), await login("seller3")];
  await as(U.owner, "select save_hq_member($1, 'دعم', $2, true)", [agent, ["support"]]);
  await as(U.owner, "select save_hq_member($1, 'مبيعات', $2, true)", [seller, ["subscribers"]]);
  const save = (u, name) => as(u, "select save_push_device($1, $2, $3)", [`https://web.push.apple.com/${name}`, "p".repeat(87), "a".repeat(22)]);
  await save(U.owner, "owner");
  await save(agent, "agent");
  await save(agent, "agent");
  await save(seller, "seller");
  for (const u of [U.otherOwner, U.cashier1, U.stranger]) await assert.rejects(save(u, "x"), /not_allowed/);
  await assert.rejects(as(U.owner, "select save_push_device('http://a', $1, $2)", ["p".repeat(87), "a".repeat(22)]), /check constraint/);

  const to = async (p, except = null, only = null) => (await admin("select push_targets($1, $2, $3) t", [p, except, only]))[0].t.map((d) => d.endpoint.split("/").pop()).sort();
  assert.deepEqual([await to("support"), await to("subscribers"), await to("billing"), await to("billing", U.owner), await to("any", null, agent)], [["agent", "owner"], ["owner", "seller"], ["owner"], [], ["agent"]]);
  await as(seller, "select remove_push_device('https://web.push.apple.com/agent')"); // جهاز غيره
  assert.deepEqual(await to("any", null, agent), ["agent"]);
  await save(seller, "agent"); // نفس الجوال دخل بحساب ثاني
  assert.deepEqual([await to("support"), await to("any", null, seller)], [["owner"], ["agent", "seller"]]);
  await as(U.owner, "select save_hq_member($1, 'مبيعات', $2, false)", [seller, ["subscribers"]]);
  assert.deepEqual(await to("subscribers"), ["owner"]);
  for (let i = 0; i < 12; i++) await save(U.owner, `o${i}`);
  assert.equal((await to("billing")).length, 10);

  await admin("select push_keys('عام', 'سري')");
  assert.deepEqual((await admin("select push_keys('ثاني', 'ثاني') k"))[0].k, { publicKey: "عام", privateKey: "سري" });
  for (const sql of ["select push_keys()", "select push_targets('any')", "select drop_push_devices('{}')", "select * from private.push_keys", "select * from private.push_devices"]) {
    await assert.rejects(as(U.owner, sql), denied, sql);
    await assert.rejects(as(null, sql, [], "anon"), denied, sql);
  }
});

test("سجل الأخطاء: كل واحد يكتب في سجل منشأته، والدعم فقط يقرأ أخطاء منشأة التذكرة", async () => {
  await db.exec(read("../../supabase/migrations/20270106000000_errors.sql"));
  await db.exec(read("../../supabase/migrations/20270106000000_errors.sql"));
  await admin("update support_messages set created_at = now() - interval '2 days'"); // حد اليوم انتهى في اختبار سابق
  await admin("update support_tickets set closed = true");
  const log = (u, message, place = "/sell") => as(u, "select log_error($1, $2, '42501', 'آيفون')", [place, message]);
  const [{ id }] = await as(U.cashier1, "select open_support('problem', 'ما يضبط البيع', false, null, gen_random_uuid()) id");
  const [{ id: other }] = await as(U.otherOwner, "select open_support('problem', 'مشكلة عندي', false, null, gen_random_uuid()) id");
  await log(U.cashier1, "أ");
  await log(U.cashier1, "أ");
  await log(U.owner, "ب", "/stock");
  await log(U.otherOwner, "ج");
  await log(U.stranger, "د"); // بدون منشأة
  await log(U.owner, "  ");
  const errors = async (ticket) => (await as(U.owner, "select hq_ticket_errors($1) e", [ticket]))[0].e;
  assert.deepEqual((await errors(id)).map((e) => [e.message, e.times, e.same, e.place]).sort(), [["أ", 2, true, "/sell"], ["ب", 1, false, "/stock"]]);
  assert.deepEqual((await errors(other)).map((e) => e.message), ["ج"]);
  for (const u of [U.cashier1, U.otherOwner, U.stranger]) await assert.rejects(as(u, "select hq_ticket_errors($1)", [id]), /not_allowed/);
  await assert.rejects(as(U.owner, "select * from private.app_errors"), denied);
  await assert.rejects(as(null, "select log_error('a','b','c','d')", [], "anon"), denied);

  // القديم ينحذف، والعدد له حد، والنص الطويل ينقص
  await admin("update private.app_errors set last_at = now() - interval '31 days' where message = 'أ'");
  await log(U.cashier1, "أ");
  assert.deepEqual((await errors(id)).filter((e) => e.message === "أ").map((e) => e.times), [1]);
  for (let i = 0; i < 205; i++) await log(U.owner, `رقم ${i}`);
  await log(U.owner, "x".repeat(5000));
  assert.equal((await admin("select count(*)::int n from private.app_errors where org_id = (select org_id from profiles where user_id = $1)", [U.owner]))[0].n, 200);
  assert.equal((await errors(id)).length, 20);
  assert.equal((await errors(id))[0].message.length, 300);
});

test("البيجر: رابط لكل طلب، وتنبيه واحد لكل «جاهز»، وكل منشأة معزولة", async () => {
  await db.exec(read("../../supabase/migrations/20270107000000_pager.sql"));
  await db.exec(read("../../supabase/migrations/20270107000000_pager.sql"));
  await as(U.owner, "update profiles set permissions = array['sell','prep','report'] where user_id = any ($1)", [[U.cashier1, U.cashier2]]);
  await as(U.owner, "update organizations set prep_on = true, pager_on = false");
  const pager = async (u, id) => (await as(u, "select order_pager($1) p", [id]))[0].p;
  const view = async (token) => (await as(null, "select public_pager($1) v", [token], "anon"))[0].v;
  const ready = (id, on = true) => as(U.cashier1, "select set_prep($1, $2)", [id, on]);
  const claim = async (id) => (await admin("select claim_pager($1) c", [id]))[0].c;
  const off = await sell(U.cashier1);
  assert.equal(await pager(U.cashier1, off.id), null);
  await ready(off.id);
  assert.equal(await claim(off.id), null);

  assert.equal((await as(U.cashier1, "update organizations set pager_on = true")).affected, 0);
  await as(U.owner, "update organizations set pager_on = true, pager_message = 'حيّاك'");
  const [one, two] = [await sell(U.cashier1), await sell(U.cashier1)];
  const { token } = await pager(U.cashier1, one.id);
  assert.match(token, /^[0-9a-f]{40}$/);
  assert.equal((await pager(U.owner, one.id)).token, token);
  for (const u of [U.cashier2, U.otherOwner, U.stranger]) assert.equal(await pager(u, one.id), null); // فرع ثاني ومنشأة ثانية
  assert.equal((await admin("select count(*)::int n from private.pager_orders where token_hash = $1", [token]))[0].n, 0); // المحفوظ البصمة فقط

  const other = (await pager(U.cashier1, two.id)).token;
  const v = await view(token);
  assert.deepEqual([v.order_no, v.status, v.message], [one.order_no, "waiting", "حيّاك"]);
  assert.equal((await view(other)).ahead, v.ahead + 1);
  for (const secret of ["total", "price", "payment", "cashier", one.id]) assert.ok(!JSON.stringify(v).includes(secret), secret);
  for (const bad of ["", "x", "a".repeat(40), one.id]) assert.equal(await view(bad), null);
  assert.equal((await as(null, "select receipt_pager($1) t", [one.id], "anon"))[0].t, token);

  // الأجهزة: 3 لكل طلب، والتنبيه ما ينحجز قبل الجاهزية ولا يتكرر بعدها
  const follow = async (t, name) => (await admin("select pager_subscribe($1, $2, $3, $4) ok", [t, `https://web.push.apple.com/${name}`, "p".repeat(87), "a".repeat(22)]))[0].ok;
  assert.equal(await follow("a".repeat(40), "x"), false);
  for (const n of ["1", "2", "3", "4"]) assert.equal(await follow(token, n), true);
  assert.equal((await pager(U.cashier1, one.id)).devices, 3);
  assert.equal(await claim(one.id), null);
  await ready(one.id);
  const c = await claim(one.id);
  assert.deepEqual([c.devices.length, c.order_no, c.token], [3, one.order_no, token]);
  assert.equal(await claim(one.id), null);
  await ready(one.id);
  assert.equal(await claim(one.id), null);
  assert.equal((await view(token)).status, "ready");
  await ready(one.id, false);
  assert.equal(await claim(one.id), null);
  await ready(one.id);
  assert.equal((await claim(one.id)).devices.length, 3);
  await admin("select pager_result($1, 2, 1)", [one.id]);

  // الملغى ما ينبّه، والمنتهي ما يفتح وتنحذف أجهزته
  await follow(other, "5");
  await admin("update sales set voided_at = now(), voided_by = $2, voided_by_name = 'س', void_reason = 'غلط' where id = $1", [two.id, U.owner]);
  await ready(two.id);
  assert.equal(await claim(two.id), null);
  assert.equal((await view(other)).status, "voided");
  await admin("update private.pager_orders set expires_at = now() - interval '1 minute' where sale_id = $1", [one.id]);
  assert.deepEqual([await view(token), await pager(U.owner, one.id), await follow(token, "6")], [null, null, false]);
  await sell(U.cashier1);
  assert.equal((await admin("select count(*)::int n from private.pager_devices where sale_id = $1", [one.id]))[0].n, 0);

  assert.deepEqual((await as(U.owner, "select pager_stats() s"))[0].s, { orders: 3, opened: 2, sent: 1, failed: 0 });
  await assert.rejects(as(U.cashier1, "select pager_stats()"), /not_allowed/);
  assert.equal((await as(U.owner, "select hq_pager() h"))[0].h.length, 1);
  await assert.rejects(as(U.otherOwner, "select hq_pager()"), /not_allowed/);
  for (const sql of [`select claim_pager('${one.id}')`, `select pager_result('${one.id}', 1, 1)`, `select pager_subscribe('${token}', 'https://a', 'b', 'c')`, "select * from private.pager_key", "select * from private.pager_orders"]) {
    await assert.rejects(as(U.owner, sql), denied, sql);
    await assert.rejects(as(null, sql, [], "anon"), denied, sql);
  }
});

test("الحضور: داخل نطاق الفرع فقط، والوقت من الخادم، والتصحيح للمالك ومحفوظ", async () => {
  const file = "../../supabase/migrations/20270108000000_attendance.sql";
  const later = "../../supabase/migrations/20270109000000_attendance_place.sql";
  const breaks = "../../supabase/migrations/20270110000000_attendance_breaks.sql";
  for (const f of [file, later, later, breaks, breaks]) await db.exec(read(f));
  const at = [24.7136, 46.6753];
  const attend = async (u, entering, [lat, lng] = at, accuracy = 20) => (await as(u, "select attend($1, $2, $3, $4) r", [entering, lat, lng, accuracy]))[0].r;
  const mine = async (u) => (await as(u, "select my_attendance() r"))[0].r;
  const month = async (u = U.owner, day = today) => (await as(u, "select attendance_month($1) r", [day]))[0].r;
  const shift = (u, user, a, b, off = []) => as(u, "select set_shift($1, $2, $3, $4)", [user, a, b, off]);
  const fix = (u, user, id, day, a, b, why = "نسي") => as(u, "select fix_attendance($1, $2, $3, $4, $5, $6)", [user, id, day, a, b, why]);
  const today = (await admin("select private.business_day($1, now())::text d", [X.org]))[0].d;
  const plus = async (n) => (await admin("select ($1::date + $2::int)::text d", [today, n]))[0].d;

  assert.deepEqual(await attend(U.cashier1, true), { problem: "no_place" });
  assert.equal((await as(U.cashier1, "update branches set lat = 1, lng = 1")).affected, 0);
  await assert.rejects(as(U.owner, "update branches set lat = 1, lng = null where id = $1", [X.b1]), /whole_place/);
  await as(U.owner, "update branches set lat = $2, lng = $3 where id = $1", [X.b1, ...at]);

  // درجة العرض 111,195 متر تقريباً
  const north = (m) => [at[0] + m / 111195, at[1]];
  assert.deepEqual(await attend(U.cashier1, true, north(340)), { problem: "far", distance: 340 });
  assert.equal((await attend(U.cashier1, true, north(160), 500)).problem, "weak");
  assert.equal((await attend(U.cashier1, true, north(160), 50)).problem, "far"); // هامش الدقة 50 متراً بالكثير
  assert.equal((await attend(U.cashier1, true, north(160), 199)).problem, "far");
  assert.deepEqual(await attend(U.cashier1, false), { problem: "not_in" });
  for (const bad of [[NaN, 1], [91, 1], [1, 181], [null, 1]]) await assert.rejects(attend(U.cashier1, true, bad), /bad_place/);
  await assert.rejects(attend(U.cashier1, true, at, -1), /bad_place/);
  assert.deepEqual(await attend(U.cashier2, true), { problem: "no_place" }); // كل موظف على فرعه
  for (const u of [U.owner, U.stopped, U.stranger]) await assert.rejects(attend(u, true), /not_allowed/);

  assert.deepEqual(await attend(U.cashier1, true, north(120), 30), {});
  assert.deepEqual(await attend(U.cashier1, true), {}); // انعاد الطلب
  let my = await mine(U.cashier1);
  assert.equal(my.today.length, 1);
  assert.match(my.in, /^\d\d:\d\d$/);
  assert.deepEqual(await attend(U.cashier1, false), {});
  assert.deepEqual(await attend(U.cashier1, false), {});
  my = await mine(U.cashier1);
  assert.equal(my.in, null);
  assert.ok(my.today[0].out);
  assert.equal((await admin("select in_distance d from private.attendance"))[0].d, 120);

  // من وين سجّل: المكان للمقبول، والمسافة فقط للمرفوض، والضغط المتكرر مرة
  const seen = (await month()).find((e) => e.id === U.cashier1);
  assert.deepEqual([seen.rows[0].in_at.distance, seen.rows[0].in_at.lng, seen.rows[0].out_at], [120, at[1], { distance: 0, lat: at[0], lng: at[1] }]);
  assert.deepEqual(seen.refused.map((x) => [x.entering, x.distance]), [[true, 340]]);
  assert.ok(!JSON.stringify(await mine(U.cashier1)).includes("distance"));
  await admin("update private.attendance set day = day - 91 where user_id = $1", [U.cashier1]);
  await attend(U.cashier1, false);
  const old = (await admin("select in_lat, out_lng, in_distance from private.attendance where user_id = $1", [U.cashier1]))[0];
  assert.deepEqual(old, { in_lat: null, out_lng: null, in_distance: 120 });
  await admin("update private.attendance set day = day + 91 where user_id = $1", [U.cashier1]);

  // العزل: المالك فقط، ومنشأته فقط
  assert.equal(seen.rows.length, 1);
  assert.ok(!(await month(U.otherOwner)).some((e) => [U.cashier1, U.cashier2].includes(e.id)));
  await assert.rejects(month(U.cashier1), /not_allowed/);
  for (const u of [U.cashier1, U.otherOwner]) {
    await assert.rejects(shift(u, U.cashier1, "16:00", "00:00"), /not_allowed/);
    await assert.rejects(fix(u, U.cashier1, null, today, "10:00", null), /not_allowed/);
  }
  for (const f of ["my_attendance()", "attend(true, 1, 1, 1)", "attendance_month(now()::date)"]) await assert.rejects(as(null, `select ${f}`, [], "anon"), denied);
  for (const t of ["shifts", "attendance", "attendance_edits", "attendance_refused", "attendance_breaks"]) await assert.rejects(as(U.owner, `select * from private.${t}`), denied);

  // الدوام يعدي منتصف الليل، والتأخير والتصحيح
  for (const [a, b, off] of [["16:00", null, []], ["16:00", "16:00", []], ["16:00", "23:00", [7]]]) await assert.rejects(shift(U.owner, U.cashier2, a, b, off), /bad_shift|check/);
  const day = await plus(-3);
  await shift(U.owner, U.cashier2, "16:00", "01:00", [5]);
  await admin("update private.shifts set from_day = $2, off_days = '{}' where user_id = $1", [U.cashier2, await plus(-9)]);
  await fix(U.owner, U.cashier2, null, day, "16:25", "01:10");
  const of = async (d = day) => (await as(U.owner, "select attendance_month($1, $2) r", [d, U.cashier2]))[0].r[0].rows.filter((r) => r.day === d);
  let [r] = await of();
  assert.deepEqual([r.in, r.out, r.minutes, r.late, r.edits.length], ["16:25", "01:10", 525, 25, 1]);
  await assert.rejects(fix(U.owner, U.cashier2, null, day, "23:00", "02:00"), /overlap/);
  await assert.rejects(fix(U.owner, U.cashier2, r.id, null, "16:00", "15:59"), /bad_time/);
  await assert.rejects(fix(U.owner, U.cashier2, null, await plus(1), "10:00", null), /bad_time/);
  await assert.rejects(fix(U.owner, U.cashier2, r.id, null, "16:00", "23:00", " "), /bad_reason/);
  await assert.rejects(fix(U.owner, U.cashier1, r.id, null, "16:00", "23:00"), /not_found/);
  await fix(U.owner, U.cashier2, r.id, null, "15:50", "00:00", "الساعة غلط");
  [r] = await of();
  assert.deepEqual([r.in, r.out, r.minutes, r.late, r.edits[1].old_in, r.edits[1].old_out], ["15:50", "00:00", 490, 0, "16:25", "01:10"]);
  await fix(U.owner, U.cashier2, r.id, null, null, null, "مكرر");
  assert.equal((await of()).length, 0);
  assert.equal((await admin("select count(*)::int n from private.attendance_edits where attendance_id = $1", [r.id]))[0].n, 3);

  // تغيير الدوام يبدأ من اليوم
  await shift(U.owner, U.cashier2, "10:00", "18:00");
  assert.deepEqual((await admin("select (private.shift_of($1, $2)).starts::text a, (private.shift_of($1, $3)).starts::text b", [U.cashier2, day, today]))[0], { a: "16:00:00", b: "10:00:00" });

  // دوام الفجر: الحضور 4:50 قبل دوام 5:00 يتبع يومه، و1:00 لدوام المسا تتبع اليوم السابق
  const time = async (t) => (await admin("select to_char(private.at_time($1, $2, $3, $4) at time zone 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI') t", [X.org, U.cashier2, day, t]))[0].t;
  assert.equal(await time("01:00"), `${await plus(-2)} 01:00`);
  await admin("update private.shifts set starts = '05:00', ends = '13:00' where user_id = $1", [U.cashier2]);
  assert.equal(await time("04:50"), `${day} 04:50`);
  assert.equal(await time("01:00"), `${await plus(-2)} 01:00`);

  // الخروج المؤقت: يطلع من أي مكان، ويرجع من الفرع فقط
  const step = async (u, out, [lat, lng] = at, accuracy = 20) => (await as(u, "select step_out($1, $2, $3, $4) r", [out, lat, lng, accuracy]))[0].r;
  const last = async () => (await mine(U.cashier1)).today.at(-1);
  assert.deepEqual(await step(U.cashier1, true), { problem: "closed" });
  await attend(U.cashier1, true);
  assert.deepEqual(await step(U.cashier1, false), {}); // ما طلع أصلاً
  assert.equal((await last()).breaks.length, 0);
  assert.deepEqual(await step(U.cashier1, true, north(900)), {});
  assert.deepEqual(await step(U.cashier1, true), {}); // ضغطتان
  assert.ok((await mine(U.cashier1)).away);
  assert.deepEqual((await last()).breaks.map((b) => [b.distance, b.back]), [[900, null]]);
  assert.deepEqual(await step(U.cashier1, false, north(900)), { problem: "far", distance: 900 });
  assert.equal((await step(U.cashier1, false, at, 300)).problem, "weak");
  await admin("update private.attendance_breaks set out_at = now() - interval '30 minutes'");
  assert.deepEqual(await step(U.cashier1, false), {});
  assert.equal((await mine(U.cashier1)).away, null);
  assert.equal((await month()).find((e) => e.id === U.cashier1).rows.at(-1).breaks[0].minutes, 30);
  assert.deepEqual(await step(U.cashier1, true, [null, null], null), {}); // الموقع مقفل
  await assert.rejects(step(U.cashier1, false, [null, null], null), /bad_place/);
  await assert.rejects(step(U.cashier1, true, [1, null]), /bad_place/);
  await attend(U.cashier1, false); // الانصراف يقفل الخروج
  assert.deepEqual((await last()).breaks.map((b) => [b.distance, !!b.back]), [[900, true], [null, true]]);
  await assert.rejects(step(U.owner, true), /not_allowed/);
  await assert.rejects(as(null, "select step_out(true, 1, 1, 1)", [], "anon"), denied);

  // نسي الانصراف: تسجيل قديم ما يمنع حضور اليوم
  await admin("insert into private.attendance (org_id, branch_id, user_id, day, in_at) values ($1, $2, $3, $4, now() - interval '20 hours')", [X.org, X.b1, U.cashier1, await plus(-1)]);
  assert.equal((await mine(U.cashier1)).in, null);
  await attend(U.cashier1, true);
  assert.ok((await mine(U.cashier1)).in);
  await as(U.owner, "update branches set lat = null, lng = null where id = $1", [X.b1]);
});

test("الباقات: كل ميزة خارج الباقة تنرفض، والنزول يوقفها ويبقي بياناتها، والمشترك ما يغيّر باقته", async () => {
  // اختبار سابق أعاد ملف المخزون، فنعيد هذا بعده مثل README. ومرتين لأنه آمن
  const file = read("../../supabase/migrations/20270111000000_plans.sql");
  await db.exec(file);
  await db.exec(file);
  const [boss, worker, stranger] = await Promise.all(["plan-owner", "plan-worker", "plan-extra"].map(async (n) => (await admin("insert into auth.users (email) values ($1) returning id", [`${n}@example.com`]))[0].id));
  const [{ id: org }] = await admin("select private.setup_organization('plan-owner@example.com', 'باقات', 'المالك', array['فرع']) id");
  const [{ id: branch }] = await admin("select id from branches where org_id = $1", [org]);
  await admin("insert into profiles (user_id, org_id, role, branch_id, name) values ($1, $2, 'cashier', $3, 'سعد')", [worker, org, branch]);
  const hq = (await admin("insert into auth.users (email) values ('plan-hq@example.com') returning id"))[0].id;
  await admin("insert into private.hq_members (user_id, email, name, permissions) values ($1, 'plan-hq@example.com', 'مالية', '{billing}')", [hq]);
  const plan = (p, u = hq) => as(u, "select set_plan($1, $2)", [org, p]);
  const now = async () => (await as(boss, "select * from organizations"))[0];
  const needs = /plan_required/;
  assert.equal((await now()).plan, "business"); // الموجود والتجربة على كل المميزات

  // الأعمال: كل شي مفتوح
  await as(boss, "update organizations set prep_on = true, pager_on = true, loyalty_every = 5, loyalty_value = 1000");
  const [{ id: beans }] = await as(boss, "insert into stock_items (org_id, name, unit) values ($1, 'بن', 'g') returning id", [org]);
  const service = (await admin("insert into services (org_id, name, price) values ($1, 'قهوة', 1000) returning id", [org]))[0].id;
  const recipe = () => as(boss, "select set_recipe($1, $2)", [service, JSON.stringify([{ choice: "", item_id: beans, qty: 18 }])]);
  const move = () => as(boss, "select move_stock($1, $2, 'receive', 100, '', $3)", [branch, beans, randomUUID()]);
  const buy = () => as(boss, "select * from create_sale($1, null, 'cash', $2, 1000, $3)", [branch, JSON.stringify([{ service_id: service, qty: 1 }]), randomUUID()]);
  const left = async () => Number((await as(boss, "select qty from stock_levels"))[0].qty);
  const shift = () => as(boss, "select set_shift($1, '09:00', '17:00', '{}')", [worker]);
  const access = (list) => as(boss, "update profiles set permissions = $1 where user_id = $2", [list, worker]);
  const attend = (go) => as(worker, "select attend($1, 24.7, 46.7, 10) r", [go]);
  await as(boss, "update organizations set sell_without_worker = true");
  await as(boss, "update branches set lat = 24.7, lng = 46.7");
  await recipe();
  await move();
  const [first] = await buy();
  assert.equal(await left(), 82);
  await shift();
  await access(["sell", "void"]); // صلاحيات خاصة
  await attend(true);

  // المتقدمة: بدون حضور ولا صلاحيات خاصة، والباقي يشتغل
  await plan("advanced");
  assert.deepEqual([(await now()).prep_on, (await now()).loyalty_every], [true, 5]);
  await move();
  await assert.rejects(shift(), needs);
  await attend(false); // اللي داخل يقدر يطلع
  await assert.rejects(attend(true), needs);
  await as(boss, "update profiles set name = 'سعد الجديد', permissions = '{void,sell}' where user_id = $1", [worker]); // نفسها، فما ترفض
  await assert.rejects(access(["sell", "report"]), needs);
  for (const { permissions } of JOBS) await access(permissions); // الأدوار الجاهزة مثل قائمة التطبيق
  await assert.rejects(admin("insert into profiles (user_id, org_id, role, branch_id, name, permissions) values ($1, $2, 'cashier', $3, 'س', '{sell,stock}')", [stranger, org, branch]), needs);

  // الأساسية: المفاتيح تقفل، والبيع يستمر وما ينقص المخزون
  const before = await left();
  await plan("basic");
  let o = await now();
  assert.deepEqual([o.prep_on, o.pager_on, o.loyalty_every, o.loyalty_points_per], [false, false, 0, 0]);
  await buy();
  assert.equal(await left(), before);
  await as(boss, "select * from void_sale($1, 'خطأ في الطلب')", [first.id]); // الإلغاء يرجّع اللي نقص
  assert.equal(await left(), before + 18);
  for (const f of [recipe, move, () => as(boss, "insert into stock_items (org_id, name, unit) values ($1, 'سكر', 'g')", [org]), () => as(boss, "update organizations set prep_on = true"), () => as(boss, "update organizations set loyalty_every = 5"), () => as(boss, "update organizations set loyalty_points_per = 100")])
    await assert.rejects(f(), needs);
  await as(boss, "update organizations set name = 'اسم جديد'");
  assert.equal((await as(boss, "select * from service_recipes")).length, 1); // المكونات محفوظة

  // المشترك ما يغيّر باقته، والتغيير لصاحب صلاحية الاشتراكات
  await assert.rejects(as(boss, "update organizations set plan = 'business'"), denied);
  await assert.rejects(plan("business", boss), /not_allowed/);
  await assert.rejects(as(boss, "select hq_plans()"), /not_allowed/);
  await assert.rejects(as(null, "select hq_plans()", [], "anon"), denied);
  await assert.rejects(plan("gold"), /invalid_plan/);

  // الدفعة تحدد الباقة، ومن غيرها تبقى
  const pay = (p, key = randomUUID()) => as(hq, "select pay_plan($1, 14900, '2027-01-01', 1, '2030-01-01', '', $2, $3)", [org, key, p]);
  await pay("advanced");
  assert.equal((await now()).plan, "advanced");
  await as(hq, "select record_payment($1, 14900, '2027-01-01', 1, '2030-01-01', '', $2)", [org, randomUUID()]);
  assert.equal((await as(hq, "select hq_plans() d"))[0].d[org], "advanced");
  await as(boss, "update organizations set prep_on = true");
  await move();
  assert.equal((await admin("select count(*)::int n from private.hq_log where action like 'غيّر الباقة%' and subject in ('باقات', 'اسم جديد')"))[0].n, 3);
});

test("ورقة اليومية: كل مبلغ عملية، وما تتكرر، وإلغاؤها كامل، ولمنشأة صاحب النظام فقط", async () => {
  const file = read("../../supabase/migrations/20270112000000_sheets.sql");
  await db.exec(file);
  await db.exec(file); // آمن مرتين
  const people = {};
  for (const n of ["boss", "worker", "limited"]) [{ id: people[n] }] = await admin("insert into auth.users (email) values ($1) returning id", [`sheet-${n}@example.com`]);
  const [{ id: org }] = await admin("select private.setup_organization('sheet-boss@example.com', 'ورقة', 'المالك', array['فرع', 'ثاني']) id");
  const branches = Object.fromEntries((await admin("select id, name from branches where org_id = $1", [org])).map((b) => [b.name, b.id]));
  for (const [n, p] of [["worker", "{sell,discount,void,report,expenses}"], ["limited", "{sell}"]])
    await admin("insert into profiles (user_id, org_id, role, branch_id, name, permissions) values ($1, $2, 'cashier', $3, $4, $5)", [people[n], org, branches["فرع"], n, p]);
  const barber = async (b) => (await admin("insert into barbers (org_id, branch_id, name) values ($1, $2, 'عامر') returning id", [org, branches[b]]))[0].id;
  const [b1, b2] = [await barber("فرع"), await barber("ثاني")];
  const [{ today }] = await admin("select private.business_day($1, now())::text today", [org]);
  const day = (n) => admin("select ($1::date + $2::int)::text d", [today, n]).then((r) => r[0].d);
  const lines = [...[10, 15, 15, 55, 25, 15, 40, 25, 30].map((x) => ["card", x * 100]), ["cash", 1500]];
  const save = (u, o = {}) => as(u, "select record_sheet($1, $2, $3, $4, $5) id", [o.branch ?? branches["فرع"], o.barber ?? b1, o.day ?? today, JSON.stringify(o.lines ?? lines), o.key ?? randomUUID()]).then((r) => r[0].id);
  const list = (u) => as(u, "select branch_sheets($1) d", [branches["فرع"]]).then((r) => r[0].d);

  // مقفلة لغير منشأة صاحب النظام، وما يقدر المشترك يشغّلها
  await assert.rejects(save(people.worker), /not_allowed/);
  await assert.rejects(as(people.boss, "update organizations set sheet_on = true"), denied);
  await admin("insert into private.platform_admins values ($1)", [people.boss]);
  await db.exec(file); // تشغيل الملف يفتحها لمنشأة صاحب النظام
  await admin("delete from private.platform_admins where user_id = $1", [people.boss]);

  const key = randomUUID();
  const id = await save(people.worker, { key });
  assert.equal(await save(people.worker, { key }), id); // نفس الطلب
  await assert.rejects(save(people.worker, { lines: lines.toReversed() }), /duplicate_sheet/); // نفس الورقة بترتيب ثاني
  let sales = await admin("select * from sales where org_id = $1 order by receipt_no", [org]);
  assert.deepEqual(sales.map((s) => [s.receipt_no, s.order_no, s.payment, s.total]), lines.map(([p, t], i) => [i + 1, i + 1, p, t]));
  assert.equal((await admin("select sum(price)::int n from sale_items i join sales s on s.id = i.sale_id where s.org_id = $1", [org]))[0].n, 24500);
  assert.equal((await as(people.worker, "select * from create_sale($1, $2, 'cash', $3, 1000, $4)", [branches["فرع"], b1, JSON.stringify([{ service_id: (await admin("insert into services (org_id, name, price) values ($1, 'قص', 1000) returning id", [org]))[0].id, qty: 1 }]), randomUUID()]))[0].receipt_no, 11); // البيع بعدها متسلسل
  assert.deepEqual((await admin("select name, active from services where org_id = $1 and name like 'من%'", [org])), [{ name: "من ورقة اليومية", active: false }]);
  let d = await list(people.worker);
  assert.deepEqual(d.sheets.map((s) => [s.barber, s.by, s.count, s.total, s.card, s.cash]), [["عامر", "worker", 10, 24500, 23000, 1500]]);
  assert.deepEqual(d.live.map((l) => [l.n, l.total]), [[1, 1000]]);
  assert.deepEqual(await list(people.limited), { sheets: [], live: [] }); // بدون صلاحية التقرير يشوف أوراقه فقط

  for (const [o, error] of [
    [{ branch: branches["ثاني"], barber: b2 }, /not_allowed/], [{ barber: b2 }, /barber_unavailable/], [{ day: await day(-2) }, /bad_day/], [{ day: await day(1) }, /bad_day/],
    ...[[], [["card", 0]], [["card", 1.5]], [["card", "10"]], [["gold", 100]], [["card"]], [5], {}, Array(101).fill(["cash", 100])].map((l) => [{ lines: l }, /invalid_sheet/]),
  ]) await assert.rejects(save(people.worker, o), error);
  assert.equal((await admin("select count(*)::int n from sales where org_id = $1", [org]))[0].n, 11);

  // الإلغاء يلغي عملياتها كلها، وبعده تنقبل من جديد
  const cancelSheet = (u, x = id, reason = "ورقة غلط") => as(u, "select void_sheet($1, $2)", [x, reason]);
  await assert.rejects(cancelSheet(people.limited), /not_allowed/);
  await assert.rejects(cancelSheet(U.owner), /not_allowed/);
  await assert.rejects(cancelSheet(people.worker, id, "x"), /reason_required/);
  await cancelSheet(people.worker);
  sales = await admin("select * from sales where org_id = $1 and sheet_id is not null", [org]);
  assert.ok(sales.every((s) => s.void_reason === "ورقة غلط"));
  assert.equal((await list(people.worker)).sheets.length, 0);
  await save(people.worker);
  const old = await save(people.worker, { day: await day(-1) });
  await assert.rejects(cancelSheet(people.worker, old), /void_day_passed/);
  await cancelSheet(people.boss, old);

  // حد قراءة الصور
  const reads = [];
  for (let i = 0; i < 31; i++) reads.push((await as(people.worker, "select begin_sheet_read($1) ok", [branches["فرع"]]))[0].ok);
  assert.deepEqual([reads[29], reads[30]], [true, false]);
  for (const q of ["select begin_sheet_read(null)", "select branch_sheets(null)", "select void_sheet(null, '')"]) await assert.rejects(as(null, q, [], "anon"), denied);
});

test("مبيعات الواتساب: تنضاف مرة، والأحدث يحل محل الأقدم، والمختلف ينتظر المالك", async () => {
  const file = read("../../supabase/migrations/20270113000000_sheet_whatsapp.sql");
  await db.exec(file);
  await db.exec(file); // آمن مرتين
  const people = {};
  for (const n of ["boss", "worker", "rival"]) [{ id: people[n] }] = await admin("insert into auth.users (email) values ($1) returning id", [`wa-${n}@example.com`]);
  const [{ id: org }] = await admin("select private.setup_organization('wa-boss@example.com', 'واتس', 'المالك', array['فرع']) id");
  const [{ id: org2 }] = await admin("select private.setup_organization('wa-rival@example.com', 'غيره', 'ثاني', array['فرعه']) id");
  await admin("update organizations set sheet_on = true where id = any ($1)", [[org, org2]]);
  const [{ id: branch }] = await admin("select id from branches where org_id = $1", [org]);
  await admin("insert into profiles (user_id, org_id, role, branch_id, name) values ($1, $2, 'cashier', $3, 'كاشير')", [people.worker, org, branch]);
  const [{ id: barber }] = await admin("insert into barbers (org_id, branch_id, name) values ($1, $2, 'عامر') returning id", [org, branch]);
  const [{ id: barber2 }] = await admin("insert into barbers (org_id, branch_id, name) select $1, id, 'منافس' from branches where org_id = $1 returning id", [org2]);
  const server = (sql, args) => as(null, sql, args, "service_role").then((r) => r[0]?.d);
  const open = (o = {}) => server("select open_sheet_photo($1, $2, $3, $4, $5) d", [o.key ?? randomUUID(), o.phone === undefined ? "966500000071" : o.phone, o.user ?? null, o.yesterday ?? false, o.at ?? new Date().toISOString()]);
  const finish = (id, lines, photo = "/9j/4AAQ") => server("select finish_sheet_photo($1, $2, 'image/jpeg', $3, $4) d", [id, photo, JSON.stringify({ amounts: [] }), JSON.stringify(lines)]);
  const send = async (lines, o) => finish((await open(o)).id, lines);
  const live = () => admin("select payment::text p, total, cashier_name c, voided_at is not null v from sales where org_id = $1 and voided_at is null order by receipt_no", [org]);
  const boss = (sql, args = []) => as(people.boss, sql, args).then((r) => r[0]?.d);
  const photos = () => boss("select sheet_photos() d");
  const review = (id, lines, o = {}) => as(o.as ?? people.boss, "select review_sheet_photo($1, coalesce($2::date, private_day.d), $3, $4) from (select (sheet_photos() -> 'photos' -> 0 ->> 'day')::date d) private_day", [id, o.day ?? null, JSON.stringify(lines), o.replace ?? false]);
  const last = async () => (await photos()).photos[0];

  // الربط للمالك فقط، والرقم لشخص واحد
  await assert.rejects(as(people.worker, "select link_sheet_phone($1, '966500000071')", [barber]), /not_allowed/);
  await assert.rejects(as(people.worker, "select sheet_photos()"), /not_allowed/);
  await assert.rejects(boss("select link_sheet_phone($1, '0500')", [barber]), /bad_phone/);
  await assert.rejects(boss("select link_sheet_phone($1, '966500000071')", [barber2]), /not_allowed/);
  await boss("select link_sheet_phone($1, '966500000071')", [barber]);
  await assert.rejects(as(people.rival, "select link_sheet_phone($1, '966500000071')", [barber2]), /phone_used/);

  // رقم غير مربوط: رد واحد وبدون أي تسجيل
  assert.deepEqual(await open({ phone: "966500000099" }), { unknown: true });
  assert.equal(await open({ phone: "966500000099" }), null);

  const key = randomUUID();
  const first = await open({ key, user: "SA.abc" });
  assert.deepEqual([first.barber, first.owner, first.allowed], ["عامر", people.boss, true]);
  assert.equal(await open({ key }), null); // واتساب يعيد نفس الرسالة
  assert.equal((await finish(first.id, [["card", 1000], ["card", 1500], ["cash", 1500]])).state, "added");
  await assert.rejects(finish(first.id, [["card", 1000]]), /not_allowed/);
  assert.deepEqual((await live()).map((s) => [s.p, s.total, s.c]), [["card", 1000, "واتساب"], ["card", 1500, "واتساب"], ["cash", 1500, "واتساب"]]);

  // أخفى رقمه: ينعرف بالمعرّف. ونفس الورقة مكررة
  assert.equal((await send([["cash", 1500], ["card", 1500], ["card", 1000]], { phone: null, user: "SA.abc" })).state, "duplicate");
  // نفس الورقة بعد ما زادت
  assert.deepEqual(await send([["card", 1000], ["card", 1500], ["card", 4000], ["cash", 1500]]).then((r) => [r.state, r.replaced]), ["added", true]);
  assert.equal((await live()).length, 4);
  // ورقة مختلفة تنتظر، وما تغيّر شيئاً
  assert.equal((await send([["card", 9000]])).state, "review");
  assert.equal((await live()).length, 4);
  let p = await last();
  assert.deepEqual([p.state, p.reviewed, p.total], ["review", false, 0]);
  const detail = await boss("select sheet_photo($1) d", [p.id]);
  assert.deepEqual([detail.photo, detail.lines, detail.others, detail.live], ["/9j/4AAQ", null, 8000, 0]);
  assert.equal(await as(people.rival, "select sheet_photo($1) d", [p.id]).then((r) => r[0].d), null);
  await assert.rejects(review(p.id, [["card", 9000]], { as: people.rival }), /not_allowed/);

  // المالك يعتمدها بدل السابقة، ثم يصحّحها، ثم يشيلها
  await review(p.id, [["card", 9000]], { replace: true });
  assert.deepEqual((await live()).map((s) => [s.p, s.total]), [["card", 9000]]);
  await review(p.id, [["card", 9500], ["cash", 500]]);
  assert.deepEqual((await live()).map((s) => [s.p, s.total, s.c]), [["card", 9500, "المالك"], ["cash", 500, "المالك"]]);
  const before = await admin("select count(*)::int n from sales where org_id = $1", [org]);
  await review(p.id, [["cash", 500], ["card", 9500]]); // بدون تغيير: مراجعة فقط
  assert.deepEqual(await admin("select count(*)::int n from sales where org_id = $1", [org]), before);
  p = await last();
  assert.deepEqual([p.state, p.reviewed, p.total], ["added", true, 10000]);
  await review(p.id, []);
  assert.equal((await live()).length, 0);
  assert.equal((await last()).state, "dismissed");

  // ما انقرت، وأمس، والاشتراك المنتهي، والحد اليومي
  assert.equal((await send([])).state, "failed");
  await review((await last()).id, [["cash", 700]]);
  assert.equal((await last()).total, 700);
  const y = await send([["cash", 800]], { yesterday: true });
  assert.equal((await admin("select (private.business_day($1, now()) - $2::date) n", [org, y.day]))[0].n, 1);
  await admin("update organizations set trial_last_day = current_date - 60 where id = $1", [org]);
  assert.equal((await send([["cash", 700], ["cash", 900]])).state, "review");
  await admin("update organizations set trial_last_day = null where id = $1", [org]);
  await admin("update private.sheet_reads set n = 30 where org_id = $1", [org]);
  assert.equal((await open()).allowed, false);
  await admin("update private.sheet_inbox set created_at = now() - interval '31 days' where org_id = $1", [org]);
  await open({ phone: "966500000098" });
  assert.equal((await admin("select count(photo)::int n from private.sheet_inbox where org_id = $1", [org]))[0].n, 0); // الصور تنحذف

  // فك الربط، والإغلاق على غير الخادم
  await boss("select link_sheet_phone($1, null)", [barber]);
  assert.deepEqual(await open(), { unknown: true });
  for (const role of ["anon", "authenticated"])
    for (const q of ["select open_sheet_photo('x', null, null, false, now())", "select finish_sheet_photo(null, null, null, null, null)"]) await assert.rejects(as(null, q, [], role), denied);
  for (const q of ["select sheet_photos()", "select sheet_photo(null)", "select link_sheet_phone(null, null)", "select review_sheet_photo(null, null, null, false)"]) await assert.rejects(as(null, q, [], "anon"), denied);
});

test("نسيت كلمة المرور: الطلب للخادم، والقائمة لمالك النظام فقط، وله حد", async () => {
  const file = read("../../supabase/migrations/20270114000000_forgot_password.sql");
  await db.exec(file);
  await db.exec(file); // آمن مرتين
  const people = {};
  for (const n of ["root", "shop", "staff"]) [{ id: people[n] }] = await admin("insert into auth.users (email) values ($1) returning id", [`pw-${n}@example.com`]);
  await admin("select private.setup_organization('pw-root@example.com', 'الإدارة', 'المالك', array['فرع'])");
  await admin("insert into private.platform_admins values ($1)", [people.root]);
  const org = (await as(null, "select finish_signup($1, 'كوفي النسيان', 'سارة', '966500000072') id", [people.shop], "service_role"))[0].id;
  const [{ id: branch }] = await admin("insert into branches (org_id, name) values ($1, 'فرع') returning id", [org]);
  await admin("insert into profiles (user_id, org_id, role, branch_id, name) values ($1, $2, 'cashier', $3, 'موظف')", [people.staff, org, branch]);
  const server = (sql, args) => as(null, sql, args, "service_role").then((r) => r[0]?.d);
  const ask = (email, ip = "a") => server("select open_password_request($1, $2) d", [email, ip]);
  const wait = (id) => server("select wait_password_request($1) d", [id]);
  const list = (u = people.root) => as(u, "select password_requests() d").then((r) => r[0].d);

  assert.deepEqual(await ask("nobody@example.com"), {});
  const one = await ask(" PW-Shop@example.com ");
  assert.deepEqual([one.name, one.org], ["سارة", "كوفي النسيان"]);
  assert.deepEqual(await list(), []); // ما ينتظر أحداً لين يفشل البريد
  assert.equal(await wait(one.id), true);
  const two = await ask("pw-shop@example.com");
  assert.equal(await wait(two.id), false); // بدون إشعار ثاني
  assert.deepEqual((await list()).map((r) => [r.id, r.org, r.email, r.phone, r.sent]), [[two.id, "كوفي النسيان", "pw-shop@example.com", "966500000072", false]]);
  // الموظف ما يوصل لمالك النظام
  assert.equal(await wait((await ask("pw-staff@example.com")).id), false);
  assert.equal((await list()).length, 1);
  await as(people.root, "select mark_password_sent($1)", [two.id]);
  assert.equal((await list())[0].sent, true);
  for (const u of [people.shop, people.staff]) {
    await assert.rejects(list(u), /not_allowed/);
    await assert.rejects(as(u, "select mark_password_sent($1)", [two.id]), /not_allowed/);
  }
  await server("select close_password_requests($1) d", [people.shop]);
  assert.deepEqual(await list(), []);

  // 5 في اليوم للحساب، و10 في الساعة للجهاز
  for (let i = 0; i < 3; i++) assert.ok((await ask("pw-shop@example.com", "b")).id);
  assert.deepEqual(await ask("pw-shop@example.com", "b"), {});
  for (let i = 0; i < 6; i++) await ask("nobody@example.com", "b");
  assert.deepEqual(await ask("pw-staff@example.com", "b"), { limited: true });
  for (const role of ["anon", "authenticated"])
    for (const q of ["select open_password_request('a', 'b')", "select wait_password_request(null)", "select close_password_requests(null)"]) await assert.rejects(as(null, q, [], role), denied);
  for (const q of ["select password_requests()", "select mark_password_sent(null)"]) await assert.rejects(as(null, q, [], "anon"), denied);
});

test("المهام والتذكيرات وديون العملاء: كل واحد يشوف حقه، والرصيد ما ينكسر، وكل عملية في السجل", async () => {
  const file = read("../../supabase/migrations/20270115000000_tasks_debts.sql");
  await db.exec(file);
  await db.exec(file); // آمن مرتين
  const [boss, c1, c2, other] = [U.owner, U.cashier1, U.cashier2, U.otherOwner];
  const [{ today }] = await admin("select private.business_day($1, now())::text today", [X.org]);
  const shift = async (n) => (await admin("select ($1::date + $2::int)::text d", [today, n]))[0].d;
  const [yesterday, tomorrow] = [await shift(-1), await shift(1)];

  // المهام
  const task = (u, o = {}) => as(u, "select add_task($1, $2, $3, $4, $5, $6) id", [o.branch ?? null, o.who ?? null, o.title ?? "تنظيف", "", o.due ?? null, o.key ?? randomUUID()]).then((r) => r[0].id);
  const titles = (u) => as(u, "select title from tasks order by title").then((r) => r.map((t) => t.title));
  const key = randomUUID();
  const all = await task(boss, { title: "أ للكل", key });
  assert.equal(await task(boss, { title: "أ للكل", key }), all); // ما تتكرر
  await task(boss, { title: "ب فرع 2", branch: X.b2 });
  const mine = await task(boss, { title: "ج لكاشير 1", who: c1, due: today });
  assert.deepEqual(await titles(boss), ["أ للكل", "ب فرع 2", "ج لكاشير 1"]);
  assert.deepEqual(await titles(c1), ["أ للكل", "ج لكاشير 1"]);
  assert.deepEqual(await titles(c2), ["أ للكل", "ب فرع 2"]);
  assert.deepEqual([...(await titles(other)), ...(await titles(U.stopped))], []);
  await assert.rejects(task(c1), /not_allowed/);
  await assert.rejects(task(boss, { who: other }), /not_allowed/);
  await assert.rejects(task(boss, { branch: X.b3 }), /not_allowed/);
  await assert.rejects(task(boss, { due: yesterday }), /invalid_day/);
  const set = (u, id, s) => as(u, "select set_task($1, $2)", [id, s]);
  for (const [u, s] of [[c2, "done"], [other, "done"], [c1, "cancelled"], [c1, "x"], [c1, null]]) await assert.rejects(set(u, mine, s), /not_allowed/);
  await set(c1, mine, "done");
  assert.equal((await as(boss, "select done_by_name n from tasks where id = $1", [mine]))[0].n, "cashier1");
  await set(c1, mine, "open");
  await set(boss, mine, "cancelled");
  await assert.rejects(set(c1, mine, "done"), /not_allowed/);
  for (const q of ["update tasks set title = 'x'", "delete from tasks", "insert into debtors (org_id) values (null)", "delete from debt_entries", "update reminders set text = 'x'", "delete from audit_log"]) await assert.rejects(as(boss, q), denied);

  // التذكيرات: وقت المنشأة، وكل موعد مرة وحدة، والمتكرر ينتظر الجاي
  const remind = (u, text, at, repeat = "") => as(u, "select add_reminder($1, (now() at time zone 'Asia/Riyadh') + $2::interval, $3, $4) id", [text, at, repeat, randomUUID()]).then((r) => r[0].id);
  const claim = () => as(null, "select claim_reminders() d", [], "service_role").then((r) => r[0].d.map((x) => x.text).sort());
  const once = await remind(boss, "دفع الكهرباء", "1 hour");
  const daily = await remind(boss, "جرد", "1 hour", "day");
  await remind(other, "تذكير غيرنا", "5 hours");
  await assert.rejects(remind(c1, "تذكير", "1 hour"), /not_allowed/);
  await assert.rejects(remind(boss, "تذكير", "-1 hour"), /invalid_time/);
  assert.deepEqual(await claim(), []);
  await as(boss, "select save_push_device('https://x.push.apple.com/a', $1, $2)", ["p".repeat(87), "a".repeat(22)]); // مالك منشأة، مو من إدارة جازة فقط
  await as(c1, "select save_push_device('https://x.push.apple.com/b', $1, $2)", ["p".repeat(87), "a".repeat(22)]);
  await assert.rejects(as(U.stopped, "select save_push_device('https://x.push.apple.com/c', $1, $2)", ["p".repeat(87), "a".repeat(22)]), /not_allowed/);
  assert.equal((await as(null, "select member_devices($1) d", [c1], "service_role"))[0].d.length, 1);
  await admin("update reminders set starts_at = starts_at - interval '3 days 2 hours', next_at = next_at - interval '3 days 2 hours' where org_id = $1", [X.org]);
  assert.deepEqual(await claim(), ["جرد", "دفع الكهرباء"]);
  assert.deepEqual(await claim(), []);
  const state = (id) => as(boss, "select due_at is not null due, next_at > now() and next_at < now() + interval '1 day' soon, closed_at is not null closed from reminders where id = $1", [id]).then((r) => r[0]);
  assert.deepEqual([await state(once), await state(daily)], [{ due: true, soon: null, closed: false }, { due: true, soon: true, closed: false }]);
  const close = (u, id, stop = false) => as(u, "select close_reminder($1, $2)", [id, stop]);
  await assert.rejects(close(other, once), /not_allowed/);
  await close(boss, once);
  await close(boss, daily);
  assert.deepEqual([await state(once), await state(daily)], [{ due: false, soon: null, closed: true }, { due: false, soon: true, closed: false }]);
  await close(boss, daily, true);
  assert.equal((await as(c1, "select * from reminders")).length, 0);
  // آخر الشهر: 31 يناير يرجع 31 مو 28
  const [{ d }] = await admin("select extract(day from private.next_reminder('2026-01-31 09:00+03', 'month', 'Asia/Riyadh') at time zone 'Asia/Riyadh')::int d");
  const [{ last }] = await admin("select extract(day from (date_trunc('month', private.next_reminder('2026-01-31 09:00+03', 'month', 'Asia/Riyadh') at time zone 'Asia/Riyadh') + interval '1 month - 1 day'))::int last");
  assert.equal(d, last);
  assert.equal((await as(boss, "select reminders_scheduled() d"))[0].d, false); // ما فيه pg_cron هنا
  await admin("select private.fire_reminders()");

  // الديون
  const debtor = (u, o = {}) => as(u, "select add_debtor($1, $2, $3, $4, '', $5, $6, $7) id", [o.branch ?? X.b1, o.name ?? "أبو فهد", o.phone ?? "966500000001", o.amount ?? 10_000, o.day ?? today, o.due ?? null, o.key ?? randomUUID()]).then((r) => r[0].id);
  const entry = (u, id, kind, amount, o = {}) => as(u, "select add_debt_entry($1, $2, $3, '', $4, $5, $6)", [id, kind, amount, o.day ?? today, o.due ?? null, o.key ?? randomUUID()]);
  const list = (u) => as(u, "select debt_list() d").then((r) => r[0].d.map((x) => [x.name, x.balance, x.late]));
  const k = randomUUID();
  const fahad = await debtor(boss, { day: yesterday, due: yesterday, key: k });
  assert.equal(await debtor(boss, { key: k }), fahad);
  await assert.rejects(debtor(boss), /debtor_exists/);
  await debtor(boss, { branch: X.b2, name: "سالم", amount: 500 }); // نفس الجوال في فرع ثاني حساب ثاني
  await assert.rejects(debtor(boss, { branch: X.b3 }), /not_allowed/);
  await assert.rejects(debtor(boss, { phone: "966500000009", day: tomorrow }), /invalid_day/);
  await assert.rejects(debtor(c1, { phone: "966500000009" }), /not_allowed/); // مقفلة للكاشير
  assert.deepEqual([await list(c1), await list(other)], [[], []]);
  await assert.rejects(as(c1, "select set_debts_staff(true)"), /not_allowed/);
  await as(boss, "select set_debts_staff(true)");
  assert.deepEqual([await list(c1), await list(c2), await list(other)], [[["أبو فهد", 10000, 10000]], [["سالم", 500, 0]], []]);
  await assert.rejects(entry(c2, fahad, "payment", 100), /not_allowed/);
  await assert.rejects(entry(other, fahad, "payment", 100), /not_allowed/);
  await assert.rejects(entry(c1, fahad, "payment", 10_001), /over_balance/);
  await assert.rejects(entry(c1, fahad, "payment", 100, { day: yesterday }), /invalid_day/);
  const pay = randomUUID();
  await entry(c1, fahad, "payment", 4000, { key: pay });
  await entry(c1, fahad, "payment", 4000, { key: pay }); // انقطع النت وانضغط مرتين
  await entry(boss, fahad, "debt", 2000, { due: tomorrow });
  assert.deepEqual(await list(boss), [["أبو فهد", 8000, 6000], ["سالم", 500, 0]]);
  const id = async (amount) => (await admin("select id from debt_entries where debtor_id = $1 and amount = $2 and voided_at is null", [fahad, amount]))[0].id;
  const cancelEntry = (u, e, reason = "سجّلته بالغلط") => as(u, "select void_debt_entry($1, $2)", [e, reason]);
  await assert.rejects(cancelEntry(boss, await id(10_000)), /negative_balance/);
  await assert.rejects(cancelEntry(boss, await id(4000), " "), /reason_required/);
  await assert.rejects(cancelEntry(c1, await id(2000)), /not_allowed/); // مو هو اللي سجّله
  await assert.rejects(cancelEntry(c2, await id(4000)), /not_allowed/);
  await cancelEntry(c1, await id(4000));
  assert.deepEqual((await list(boss))[0], ["أبو فهد", 12000, 10000]);
  await as(c1, "select edit_debtor($1, 'أبو فهد الجديد', '')", [fahad]);
  await assert.rejects(as(c2, "select edit_debtor($1, 'لا', '')", [fahad]), /not_allowed/);
  await as(boss, "select set_debts_staff(false)");
  assert.deepEqual(await list(c1), []);

  // سجل العمليات للمالك فقط، ولمنشأته
  const log = await as(boss, "select user_name u, action a, detail d from audit_log order by id");
  assert.ok(log.some((l) => l.u === "cashier1" && l.a === "سجّل سداد دين" && l.d === "أبو فهد، 40 ر.س"));
  assert.ok(log.some((l) => l.a === "ألغى سداد دين" && l.d.includes("سجّلته بالغلط")));
  assert.ok(!log.some((l) => l.d === "تذكير غيرنا"));
  assert.equal((await as(c1, "select * from audit_log")).length, 0);

  for (const role of ["anon", "authenticated"]) for (const q of ["select claim_reminders()", "select member_devices(null)", "select set_site('https://a.b')"]) await assert.rejects(as(null, q, [], role), denied);
  for (const q of ["select debt_list()", "select add_task(null, null, 'xx', '', null, null)", "select * from tasks", "select * from debtors"]) await assert.rejects(as(null, q, [], "anon"), denied);
});
