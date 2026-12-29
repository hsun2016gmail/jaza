import assert from "node:assert/strict";
import { test } from "node:test";
import { hasNew, waited } from "../../lib/prep.ts";

test("التحضير: مدة الانتظار، والتنبيه للطلب الجديد فقط", () => {
  assert.deepEqual([0, 1, 59, 75].map(waited), ["الآن", "منذ 1 د", "منذ 59 د", "منذ 1 س و15 د"]);
  const q = (waiting, ready = []) => ({ waiting: waiting.map((id) => ({ id })), ready: ready.map((id) => ({ id })) });
  assert.equal(hasNew(q(["a"]), q(["a", "b"])), true);
  assert.equal(hasNew(q(["a"], ["b"]), q(["a", "b"])), false); // رجع من الجاهز
  assert.equal(hasNew(q(["a", "b"]), q(["b"], ["a"])), false);
});
