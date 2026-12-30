import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanMessage, cleanPlace, deviceOf, explain, isNoise, placeName } from "../../lib/errors.ts";

test("ما تنحفظ بيانات عميل مع الخطأ", () => {
  const id = "20efa89b-a794-4074-9ab0-8b2299953527";
  assert.equal(cleanPlace(`https://x.app/receipts/${id}?q=0501234567`), "/receipts/*");
  assert.equal(cleanPlace("/manage/loyalty?q=0501234567"), "/manage/loyalty");
  assert.equal(cleanPlace(""), "/");
  assert.equal(cleanMessage(`رقم 0501234567 و+966 50 123 4567 و٠٥٠١٢٣٤٥٦٧ بريد a.b@c.com و${id}`), "رقم * و* و* بريد * و*");
  assert.equal(cleanMessage("code 42501 [1234]"), "code 42501 [1234]");
  assert.equal(cleanMessage("x".repeat(900)).length, 300);
});

test("الخطأ يظهر للدعم بكلام مفهوم", () => {
  assert.deepEqual(["/sell", "/report/review", "/report", "/stock/recipes/*", "/x"].map(placeName), ["البيع", "قائمة المراجعة", "التقرير اليومي", "المكونات", "شاشة غير معروفة"]);
  const said = (code, message = "") => explain({ code, message });
  assert.match(said("42501"), /صلاحية/);
  assert.match(said("server", "تعذر قراءة المخزون: canceling statement due to statement timeout"), /تأخرت/);
  assert.match(said("PGRST202"), /ملف تحديث/);
  assert.match(said("client", "ChunkLoadError: Loading chunk 5 failed"), /قديمة/);
  assert.match(said("client", "TypeError: x is undefined"), /على جهازه/);
  assert.match(said("server", "شي غريب"), /غير معتاد/);
  assert.deepEqual(["TypeError: Failed to fetch", "Load failed", "Script error.", "", "TypeError: x is undefined"].map(isNoise), [true, true, true, true, false]);
  assert.equal(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), "آيفون");
});
