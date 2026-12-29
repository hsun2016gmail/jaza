import assert from "node:assert/strict";
import { test } from "node:test";
import { cashSuggestions } from "../../lib/change.ts";
import { change, dashboard, topItems } from "../../lib/dashboard.ts";

const sale = (business_day, time, total, o = {}) => ({
  branch_id: "1", branch_name: "أ", barber_id: "b", barber_name: "خالد", payment: "cash", total, business_day,
  created_at: `${business_day}T${time}:00+03:00`, voided_at: null, ...o,
});
test("اللوحة: المقارنة لنفس الوقت، والملغاة خارج الأرقام", () => {
  const d = dashboard([
    sale("2026-03-10", "10:00", 3000), sale("2026-03-10", "11:00", 9000, { voided_at: "x" }),
    sale("2026-03-09", "10:00", 2000), sale("2026-03-09", "20:00", 7000), // بعد وقت المقارنة
    sale("2026-03-03", "10:00", 4000), sale("2026-03-03", "20:00", 5000), sale("2026-02-25", "10:00", 1000),
  ], "2026-03-10", new Date("2026-03-10T12:00:00+03:00"));
  assert.deepEqual([d.today.total, d.today.count, d.today.voided.length, d.todayChange], [3000, 1, 1, 50]);
  assert.deepEqual(d.days.map((x) => x.total), [0, 0, 0, 0, 0, 9000, 3000]);
  assert.deepEqual([d.week.total, d.weekChange], [12000, 140]); // مقابل 4000 + 1000
  assert.equal(d.branches.get("1").total, 3000);
  assert.equal(change(5, 0), null);
});
test("الأكثر مبيعاً يجمع الاختيارات", () => {
  const items = [["لاتيه", 2, 1600], ["شاي", 3, 600], ["لاتيه", 2, 1900]].map(([service_name, qty, price]) => ({ service_name, qty, price }));
  assert.deepEqual(topItems(items, 1), [{ name: "لاتيه", qty: 4, total: 7000 }]);
});
test("مبالغ الكاش المقترحة", () => {
  assert.deepEqual(cashSuggestions(6500), [7000, 10000, 20000, 50000]);
  assert.deepEqual(cashSuggestions(10000), [20000, 50000]);
  assert.deepEqual(cashSuggestions(60000), [100000]);
});
