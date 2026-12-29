import assert from "node:assert/strict";
import { test } from "node:test";
import { lineKey, parseChoices, priceLine } from "../../lib/options.ts";

test("الأنواع والإضافات من النموذج", () => {
  assert.deepEqual(parseChoices([" وسط ", "كبير", ""], ["", "٣٫٥", ""], 10), [{ name: "وسط", price: 0 }, { name: "كبير", price: 350 }]);
  assert.match(parseChoices([""], ["3"], 10), /اكتب الاسم/);
  assert.match(parseChoices(["أ", "أ"], ["", ""], 10), /مكرر/);
  assert.match(parseChoices(["أ"], ["-1"], 10), /غير صحيحة/);
  assert.match(parseChoices(["أ", "ب"], ["", ""], 1), /الحد/);
});
test("سعر السطر، والاختيار المحذوف يطلع من الطلب", () => {
  const p = { id: "1", name: "لاتيه", price: 1600, category: "", sizes: [{ name: "وسط", price: 0 }, { name: "كبير", price: 300 }], extras: [{ name: "شوفان", price: 400 }] };
  const line = { id: "1", size: "كبير", extras: ["شوفان"], qty: 2 };
  assert.equal(priceLine(line, [p]).price, 2300);
  for (const bad of [{ size: "" }, { size: "صغير" }, { extras: ["لوز"] }, { id: "2" }]) assert.equal(priceLine({ ...line, ...bad }, [p]), null);
  assert.notEqual(lineKey(line), lineKey({ ...line, extras: [] }));
});
