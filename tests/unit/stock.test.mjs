import assert from "node:assert/strict";
import { test } from "node:test";
import { formatQty, parseQty, shortages, shortageText } from "../../lib/stock.ts";

test("الكميات: القراءة بالعربي والكيلو، والعرض بدون ضياع كسور", () => {
  assert.deepEqual([parseQty("١٫٥", 1000), parseQty("1,200"), parseQty("0"), parseQty("0.125", 1000)], [1500, 1200, 0, 125]);
  for (const bad of ["", "-3", "abc", "1.2345", "0.001", "99999999"]) assert.equal(parseQty(bad), null, bad);
  assert.deepEqual([formatQty(1500, "g"), formatQty(1505, "ml"), formatQty(12000, "piece"), formatQty(-2000, "ml"), formatQty(7.5, "g")], ["1.5 كيلو", "1,505 مل", "12,000 حبة", "\u200e−2 لتر", "7.5 جرام"]);
});

test("الناقص: عند الحد أو أقل، والموقوف واللي ما انسجّل ما ينحسبون", () => {
  const item = (name, qty, low_level, active = true) => ({ id: name, name, unit: "piece", low_level, active, photo_id: null, levels: qty === null ? [] : [{ branch_id: "a", qty }] });
  const list = shortages([item("كوب", 5, 5), item("غطاء", 6, 5), item("حليب", 0, 0), item("سكر", null, 5), item("قديم", 0, 5, false)], [{ id: "a", name: "الشمال" }]);
  assert.deepEqual(list.map((s) => s.item.name), ["كوب", "حليب"]);
  assert.equal(shortageText("كوفي", list), "كوفي\nالأصناف الناقصة\n\n*الشمال*\n- كوب: باقي 5 حبة\n- حليب: باقي 0 حبة");
});
