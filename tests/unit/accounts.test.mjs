import assert from "node:assert/strict";
import { test } from "node:test";
import { addMonths, isMonth, parsePercent, parseSalary, totals } from "../../lib/accounts.ts";

test("النسبة والراتب: الأرقام العربية والفاضي والغلط", () => {
  for (const [text, bp] of [["40", 4000], ["١٢٫٥٪", 1250], ["", 0], ["0", 0], ["100", 10000], ["100.01", null], ["-5", null], ["abc", null], ["1.234", null]])
    assert.equal(parsePercent(text), bp, text);
  for (const [text, v] of [["", 0], ["0", 0], ["٢٥٠٠", 250000], ["2,500.50", 250050], ["-1", null], ["x", null]])
    assert.equal(parseSalary(text), v, text);
});
test("الشهور تعبر السنة", () => {
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(addMonths("2025-11", 3), "2026-02");
  assert.deepEqual(["2026-13", "2026-1", "", undefined, "2026-09"].map(isMonth), [false, false, false, false, true]);
});
test("الصافي = المبيعات ناقص كل المصاريف", () => {
  const b = { id: "1", name: "ف", sales: 1000, expenses: { bills: 100, other: 50 }, fixed: 200, wages: 300 };
  assert.deepEqual(totals([b, { ...b, sales: 0, expenses: {} }]), { sales: 1000, expenses: 150, fixed: 400, wages: 600, net: -150 });
});
