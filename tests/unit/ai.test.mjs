import assert from "node:assert/strict";
import { test } from "node:test";
import { insightsOf } from "../../lib/ai/insights.ts";
import { periodOf, sameTime } from "../../lib/ai/period.ts";
import { addDays } from "../../lib/day.ts";

test("الفترات: المقارنة بنفس الطول، ونهاية الشهر القصير", () => {
  const p = (name, today) => { const { from, to, before } = periodOf(name, today); return [from, to, before.from, before.to]; };
  assert.deepEqual(p("today", "2026-03-10"), ["2026-03-10", "2026-03-10", "2026-03-03", "2026-03-03"]);
  assert.deepEqual(p("yesterday", "2026-03-01"), ["2026-02-28", "2026-02-28", "2026-02-21", "2026-02-21"]);
  assert.deepEqual(p("week", "2026-03-10"), ["2026-03-04", "2026-03-10", "2026-02-25", "2026-03-03"]);
  assert.deepEqual(p("month", "2026-03-10"), ["2026-03-01", "2026-03-10", "2026-02-01", "2026-02-10"]);
  assert.deepEqual(p("month", "2026-03-31"), ["2026-03-01", "2026-03-31", "2026-02-01", "2026-02-28"]);
  assert.deepEqual(p("last_month", "2026-01-05"), ["2025-12-01", "2025-12-31", "2025-11-01", "2025-11-30"]);
  // اليوم ما اكتمل: ما نحسب من الأسبوع الماضي إلا لنفس الساعة. والفترة المكتملة تنحسب كاملة
  const now = new Date("2026-03-10T12:00:00Z");
  const at = (t) => ({ created_at: t });
  const today = sameTime(periodOf("today", "2026-03-10"), "2026-03-10", now);
  assert.deepEqual([today(at("2026-03-03T11:59:00Z")), today(at("2026-03-03T12:01:00Z"))], [true, false]);
  assert.equal(sameTime(periodOf("yesterday", "2026-03-10"), "2026-03-10", now)(at("2026-03-02T23:00:00Z")), true);
});

const today = "2026-03-29"; // الأحد
const sale = (ago, total, o = {}) => ({ branch_id: "1", branch_name: "العليا", barber_id: null, barber_name: null, payment: "cash", total, business_day: addDays(today, -ago), created_at: "", voided_at: null, ...o });
const days = (from, to) => Array.from({ length: from - to + 1 }, (_, i) => from - i);
const run = (o) => insightsOf({ today, sales: [], expenses: [], month: null, lastMonth: null, low: [], ...o });
const titles = (o, kind) => run(o).list.filter((i) => !kind || i.kind === kind).map((i) => i.title);

test("تنبيهات المبيعات: نزول وارتفاع وفرع، وتسكت إذا البيانات ما تكفي أو اليوم ناقص", () => {
  assert.deepEqual(run({}), { enough: false, list: [] });
  assert.deepEqual(run({ sales: days(10, 8).map((d) => sale(d, 10_000)) }).enough, false); // 3 أيام فقط
  const before = days(14, 8).map((d) => sale(d, 10_000));
  const down = run({ sales: [...before, ...days(7, 1).map((d) => sale(d, 8000)), sale(0, 900_000)] }); // مبيعات اليوم ما تدخل
  assert.equal(down.enough, true);
  assert.deepEqual(down.list.map((i) => [i.kind, i.title]), [["alert", "المبيعات نزلت 20%"]]);
  assert.match(down.list[0].text, /560 ر\.س.*700 ر\.س.*العمليات 7 ثم 7، ومتوسط العملية 100 ر\.س ثم 80 ر\.س/);
  assert.deepEqual(titles({ sales: [...before, ...days(7, 1).map((d) => sale(d, 9000))] }), []); // 10% عادي
  assert.deepEqual(titles({ sales: [...before, ...days(7, 1).map((d) => sale(d, 13_000))] }), ["المبيعات ارتفعت 30%"]);
  const other = { branch_id: "2", branch_name: "النرجس" };
  assert.deepEqual(titles({ sales: [...before, ...days(14, 8).map((d) => sale(d, 10_000, other)), ...days(7, 1).map((d) => sale(d, 16_000)), ...days(7, 1).map((d) => sale(d, 5000, other))] }), ["النرجس نزل 50%"]);
});

test("الإلغاءات والمصاريف والرواتب والنواقص", () => {
  const steady = days(14, 1).map((d) => sale(d, 10_000));
  assert.deepEqual(titles({ sales: [...steady, ...[1, 2, 3].map((d) => sale(d, 500, { voided_at: "x" }))] }), ["عمليات ملغاة كثيرة: 3"]);
  const spend = (ago, amount, category = "supplies") => ({ branch_id: "1", category, amount, business_day: addDays(today, -ago) });
  const old = [40, 45, 50].map((d) => spend(d, 20_000));
  const [up] = run({ expenses: [...old, spend(3, 60_000), spend(4, 30_000, "bills")] }).list;
  assert.equal(up.title, "المصاريف زادت 50%");
  assert.match(up.text, /أكبر زيادة في فواتير: 0 ر\.س ثم 300 ر\.س/);
  assert.deepEqual(titles({ expenses: [...old, spend(3, 70_000)] }), []); // 17% عادي
  const worker = (o) => ({ name: "عامر", has_terms: true, net: 100_000, payroll_id: null, ...o });
  const month = (workers, sales = 1_000_000, fixed = 0) => ({ month: "2026-02-01", workers, branches: [{ sales, expenses: {}, fixed, wages: 0 }] });
  assert.deepEqual(titles({ lastMonth: month([worker(), worker({ payroll_id: "x" }), worker({ net: 0 })], 100, 5000), low: ["بن"] }), ["فبراير 2026 طلع بخسارة", "رواتب ما انصرفت: 1", "أصناف قاربت تخلص: 1"]);
  const late = run({ lateTasks: [{ title: "جرد", who: "سعد" }], lateDebts: [1, 2, 3, 4].map((n) => ({ name: `عميل ${n}`, late: 1000 })) }).list;
  assert.deepEqual(late.map((i) => i.title), ["ديون فات موعدها: 40 ر.س", "مهام متأخرة: 1"]);
  assert.match(late[0].text, /عميل 3 \(10 ر\.س\)، وغيرهم/);
  assert.deepEqual(titles({ month: month([worker({ has_terms: false })]) }), ["كمّل الرواتب عشان يصدق الصافي"]);
});

test("الاقتراحات من أربعة أسابيع: أضعف يوم، ومتوسط العملية", () => {
  // 28 يوماً، عمليتان كل يوم، والثلاثاء أضعف
  const sales = days(28, 1).flatMap((d) => { const tue = new Date(`${addDays(today, -d)}T00:00:00Z`).getUTCDay() === 2; return [sale(d, tue ? 1000 : 10_000), sale(d, tue ? 1000 : 10_000)]; });
  const tips = run({ sales, expenses: [{ branch_id: "1", category: "bills", amount: 1, business_day: today }] }).list;
  assert.deepEqual(tips.map((t) => t.title), ["نشّط يوم الثلاثاء", "ارفع متوسط العملية"]);
  assert.match(tips[0].text, /متوسطه 20 ر\.س.*بمتوسط 200 ر\.س/);
  assert.match(tips[1].text, /يطلع لك 112 ر\.س/); // 56 عملية × ريالين
  assert.ok(titles({ sales, month: { month: "2026-03-01", workers: [], branches: [] } }).includes("سجّل مصاريفك"));
});
