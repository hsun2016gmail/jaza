import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, businessDay, isDay } from "../../lib/day.ts";

test("يوم العمل يبدأ 5 الفجر بتوقيت الرياض", () => {
  const day = (iso, start = 5) => businessDay(new Date(iso), "Asia/Riyadh", start);
  assert.equal(day("2026-01-10T23:30:00+03:00"), "2026-01-10");
  assert.equal(day("2026-01-11T00:30:00+03:00"), "2026-01-10");
  assert.equal(day("2026-01-11T04:59:59+03:00"), "2026-01-10");
  assert.equal(day("2026-01-11T05:00:00+03:00"), "2026-01-11");
  assert.equal(day("2026-03-01T01:00:00+03:00"), "2026-02-28");
  assert.equal(day("2027-01-01T02:00:00+03:00"), "2026-12-31");
  assert.equal(day("2026-01-11T00:00:00+03:00", 0), "2026-01-11");
});

test("التنقل بين الأيام ورفض التاريخ الغلط", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(isDay("2026-01-15"), true);
  for (const wrong of ["2026-02-30", "2026-13-01", "15-01-2026", "", undefined, ["2026-01-15"]]) assert.equal(isDay(wrong), false);
});
