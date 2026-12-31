import assert from "node:assert/strict";
import { test } from "node:test";
import { checkRead, parseAmounts, sheetChecks, sheetLines, sheetTotals } from "../../lib/sheet.ts";

test("مبالغ الورقة: أرقام عربية وفواصل وعشري، وأول كلمة غلط تبيّن", () => {
  assert.deepEqual(parseAmounts("١٠ ١٥، 12.5\n55+25"), { amounts: [1000, 1500, 1250, 5500, 2500], bad: null });
  assert.deepEqual(parseAmounts("10,15"), { amounts: [1000, 1500], bad: null });
  assert.deepEqual(parseAmounts("  "), { amounts: [], bad: null });
  assert.equal(parseAmounts("10 خمسة 5").bad, "خمسة");
  assert.equal(parseAmounts("10 0").bad, "0");
  assert.equal(parseAmounts("100000").bad, "100000"); // أكبر من حد المبلغ
});

test("رد القراءة ينفحص: بدون مبالغ يرفض، والسطر الغلط يخلي الباقي غير مؤكد", () => {
  const one = { amount: 10, payment: "card", sure: true };
  assert.deepEqual(checkRead({ amounts: [one], written_total: 10, terminal: { total: 10, count: 1 } }), { amounts: [one], written: 10, terminal: { total: 10, count: 1 } });
  assert.deepEqual(checkRead({ amounts: [one, { amount: -5, payment: "card", sure: true }], written_total: null, terminal: null }), { amounts: [{ ...one, sure: false }], written: null, terminal: null });
  for (const bad of [null, {}, { amounts: [] }, { amounts: [{ amount: "10", payment: "card" }] }]) assert.equal(checkRead(bad), null);
});

test("المقارنة بكشف الجهاز والمكتوب، والإجمالي في الرد", () => {
  const read = { amounts: [{ amount: 10, payment: "card", sure: true }, { amount: 12.5, payment: "card", sure: false }, { amount: 15, payment: "cash", sure: true }], written: 37.5, terminal: { total: 22.5, count: 2 } };
  const lines = sheetLines(read);
  assert.deepEqual(lines, [["card", 1000], ["card", 1250], ["cash", 1500]]);
  assert.deepEqual(sheetChecks(read, lines).map(([ok]) => ok), [true, true, false]);
  assert.deepEqual(sheetChecks(read, lines.slice(1)).map(([ok]) => ok), [false, false, false]);
  assert.equal(sheetTotals(lines), "شبكة 22.50 ر.س، كاش 15 ر.س. الإجمالي 37.50 ر.س");
});
