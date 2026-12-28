import assert from "node:assert/strict";
import { test } from "node:test";
import { cameraTime, duration, reviewItems } from "../../lib/review.ts";

const sale = (id, time, voided = false) => ({ id, branch_id: "b", receipt_no: 1, barber_name: "", total: 1, created_at: `2026-01-15T${time}+03:00`, voided_at: voided ? "2026-01-15T23:00:00+03:00" : null, voided_by_name: null, void_reason: null });

test("الفترات الفاضية: بين عمليتين فقط، والملغاة تقطعها، وبدون ترتيب مسبق", () => {
  const sales = [sale("c", "19:00:00"), sale("a", "17:00:00"), sale("b", "17:59:59"), sale("d", "19:30:00", true), sale("e", "20:29:00")];
  const { gaps, voids } = reviewItems(sales, 60);
  assert.deepEqual(gaps.map((g) => [g.key, g.minutes]), [["gap:b", 60]]);
  assert.deepEqual(voids.map((v) => v.key), ["void:d"]);
  assert.deepEqual(reviewItems(sales, 30).gaps.length, 4);
  assert.deepEqual(reviewItems([], 30), { voids: [], gaps: [] });
  assert.deepEqual(reviewItems([sale("a", "17:00:00")], 30).gaps, []);
});
test("وقت الكاميرا: يعبر منتصف الليل، ومع فرق الساعة", () => {
  assert.equal(cameraTime("2026-01-15T22:30:05Z", "Asia/Riyadh"), "2026/01/16 01:30:05");
  assert.equal(cameraTime("2026-01-15T21:02:00Z", "Asia/Riyadh", -3), "2026/01/15 23:59:00");
  assert.equal(cameraTime("2026-01-15T21:00:00Z", "Asia/Riyadh"), "2026/01/16 00:00:00");
  assert.deepEqual([45, 60, 135].map(duration), ["45 د", "1 س", "2 س و15 د"]);
});
