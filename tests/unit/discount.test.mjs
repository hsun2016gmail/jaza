import assert from "node:assert/strict";
import { test } from "node:test";
import { wordsOf } from "../../lib/activity.ts";
import { discountOf, discountProblem } from "../../lib/discount.ts";
import { summarize } from "../../lib/report.ts";

test("الخصم بالريال والنسبة، والنسبة ما تتعدى الحد بسبب التقريب", () => {
  assert.equal(discountOf("", "amount", 4000), 0);
  assert.equal(discountOf("٥٫٥", "amount", 4000), 550);
  assert.equal(discountOf("10", "percent", 2505), 250);
  assert.equal(discountOf("abc", "amount", 4000), null);
  assert.equal(discountOf("101", "percent", 4000), null);
  assert.equal(discountProblem(250, 2505, 10), null);
  assert.match(discountProblem(251, 2505, 10), /أقصى خصم/);
  assert.match(discountProblem(4000, 4000, 100), /أقل من المبلغ/);
  assert.match(discountProblem(null, 4000, 100), /بشكل صحيح/);
  assert.equal(discountProblem(0, 0, 0), null);
});
test("كلمات النشاط، والقديم أو الغلط يرجع للحلاقة", () => {
  assert.equal(wordsOf({ activity: "repair" }).the, "الفني");
  for (const activity of [undefined, "x", "toString"]) assert.equal(wordsOf({ activity }).the, "الحلاق");
});
test("التقرير: بيع بدون موظف ومجموع الخصومات بدون الملغاة", () => {
  const sale = { branch_id: "b", payment: "cash", voided_at: null };
  const s = summarize([
    { ...sale, barber_id: null, barber_name: null, total: 900, discount: 100 },
    { ...sale, barber_id: "1", barber_name: "فني", total: 500, discount: 0 },
    { ...sale, barber_id: null, barber_name: null, total: 100, discount: 50, voided_at: "x" },
    { ...sale, barber_id: "1", barber_name: "فني", total: 500 }, // قبل ملف الخصم
  ]);
  assert.deepEqual([s.total, s.discount], [1900, 100]);
  assert.deepEqual(s.barbers.map((b) => [b.name, b.total]), [["فني", 1000], ["بدون تحديد", 900]]);
});
