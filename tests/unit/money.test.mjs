import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPrice, parsePrice } from "../../lib/money.ts";

test("قراءة السعر", () => {
  for (const [text, halalas] of [["40", 4000], ["12.5", 1250], ["12,50", 1250], ["١٢٫٥", 1250], ["۴۰", 4000], [" 1,200 ", 120000], ["١٬٢٠٠", 120000], ["19.99", 1999], ["100000", 10000000]])
    assert.equal(parsePrice(text), halalas, text);
  for (const text of ["", "0", "-5", "abc", "1.234.5", "1e3", "12.345x", "100000.01", "٫٥"])
    assert.equal(parsePrice(text), null, text);
});
test("عرض السعر", () => {
  assert.equal(formatPrice(4000), "40 ر.س");
  assert.equal(formatPrice(125050), "1,250.50 ر.س");
});
