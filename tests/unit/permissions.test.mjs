import assert from "node:assert/strict";
import { test } from "node:test";
import { can, homeOf, jobOf, JOBS } from "../../lib/permissions.ts";

test("الأدوار: قبل الملف مثل الكاشير، والمالك له كل شيء، وكل دور له شاشته الأولى", () => {
  const old = { role: "cashier" };
  assert.deepEqual([can(old, "sell"), can(old, "void"), can(old, "void_any"), jobOf(old), homeOf(old)], [true, true, false, "كاشير", "/sell"]);
  assert.equal(can({ role: "owner", permissions: [] }, "void_any"), true);
  for (const j of JOBS) assert.equal(jobOf({ permissions: j.permissions.toReversed() }), j.name);
  assert.equal(jobOf({ permissions: ["sell", "report"] }), "موظف");
  assert.deepEqual([["report", "expenses"], ["expenses"], ["prep"], []].map((permissions) => homeOf({ role: "cashier", permissions })), ["/report", "/expenses", "/prep", "/receipts"]);
});
