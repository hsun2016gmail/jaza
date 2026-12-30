import assert from "node:assert/strict";
import { test } from "node:test";
import { hasFeature, isPlan, planPrice } from "../../lib/plans.ts";

test("السعر لكل فرع، والسنة بعشرة شهور", () => {
  assert.equal(planPrice("basic", 1, 1), 9900);
  assert.equal(planPrice("advanced", 2, 3), 89400);
  assert.equal(planPrice("business", 2, 12), 398000);
});

test("كل باقة فيها اللي قبلها، وبدون باقة كل شي مفتوح", () => {
  const has = (plan) => ["prep", "loyalty", "stock", "attendance", "permissions"].filter((f) => hasFeature({ plan }, f)).length;
  assert.deepEqual(["basic", "advanced", "business", undefined].map(has), [0, 3, 5, 5]);
  assert.ok(isPlan("basic") && !isPlan("toString") && !isPlan(""));
});
