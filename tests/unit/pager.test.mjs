import assert from "node:assert/strict";
import { test } from "node:test";
import { aheadText, notifiedText, TOKEN } from "../../lib/pager.ts";

test("البيجر: الموظف يعرف متى ينادي بصوته", () => {
  assert.equal(notifiedText(5, null), "");
  assert.match(notifiedText(5, { devices: 2, sent: 1 }), /^طلب 5: أرسلنا/);
  assert.match(notifiedText(5, { devices: 0, sent: 0 }), /ما فعّل الإشعارات. نادِ رقمه/);
  assert.match(notifiedText(5, { devices: 1, sent: 0 }), /ما انرسل/);
  assert.deepEqual([0, 1, 2, 3, 11].map(aheadText), ["طلبك هو التالي", "قبلك طلب واحد", "قبلك طلبان", "قبلك 3 طلبات", "قبلك 11 طلباً"]);
  assert.ok(TOKEN.test("a".repeat(40)) && !TOKEN.test("a".repeat(39)) && !TOKEN.test("A".repeat(40)));
});
