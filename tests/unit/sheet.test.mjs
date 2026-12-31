import assert from "node:assert/strict";
import { test } from "node:test";
import { checkRead, parseAmounts } from "../../lib/sheet.ts";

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
