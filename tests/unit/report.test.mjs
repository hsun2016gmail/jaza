import assert from "node:assert/strict";
import { test } from "node:test";
import { summarize } from "../../lib/report.ts";

const sale = (barber, payment, total, voided = false) => ({
  id: "x", branch_id: "b", branch_name: "ب", receipt_no: 1, barber_id: barber, barber_name: `حلاق ${barber}`,
  payment, total, voided_at: voided ? "2026-01-01" : null, voided_by_name: null, void_reason: null,
});

test("الملخص يجمع حسب الدفع والحلاق ويستبعد الملغاة", () => {
  const s = summarize([sale("1", "cash", 4000), sale("2", "card", 9000), sale("1", "transfer", 2550), sale("2", "cash", 70000, true)]);
  assert.equal(s.total, 15550);
  assert.equal(s.count, 3);
  assert.deepEqual(s.payments, { cash: 4000, card: 9000, transfer: 2550 });
  assert.deepEqual(s.barbers, [
    { id: "2", name: "حلاق 2", count: 1, total: 9000 },
    { id: "1", name: "حلاق 1", count: 2, total: 6550 },
  ]);
  assert.equal(s.voided.length, 1);
  assert.equal(s.voidedTotal, 70000);
  // كل تقسيم لازم يساوي الإجمالي
  assert.equal(Object.values(s.payments).reduce((a, b) => a + b), s.total);
  assert.equal(s.barbers.reduce((a, b) => a + b.total, 0), s.total);
});
test("يوم بدون عمليات", () => {
  const s = summarize([]);
  assert.deepEqual([s.total, s.count, s.barbers, s.voided], [0, 0, [], []]);
});
