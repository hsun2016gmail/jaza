import assert from "node:assert/strict";
import { test } from "node:test";
import { clock, daysOf, duration, problemText, totalsOf } from "../../lib/attendance.ts";
import { mapsUrl, parsePlace, pinInEmbed, placeId } from "../../lib/place.ts";

test("موقع قوقل ماب: الدبوس قبل وسط الشاشة، والروابط الغريبة مرفوضة", () => {
  const at = { lat: 24.7136, lng: 46.6753 };
  for (const t of [
    "24.7136, 46.6753", "24.7136،46.6753", "(24.7136,46.6753)",
    "https://www.google.com/maps/place/X/@24.9,46.1,17z/data=!3m1!4b1!4m6!3m5!1s0x3e2f:0x1!8m2!3d24.7136!4d46.6753!16s",
    "https://maps.google.com/?q=24.7136,46.6753", "https://www.google.com/maps/search/?api=1&query=24.7136%2C46.6753",
    "https://www.google.com/maps/search/24.7136,+46.6753?entry=tts", "https://www.google.com/maps/@24.7136,46.6753,17z",
  ]) assert.deepEqual(parsePlace(t), at, t);
  for (const t of ["", "كوفي", "0,0", "95,46", "24,200", "https://maps.app.goo.gl/AbC", "%E0%A4%A"]) assert.equal(parsePlace(t), null, t);
  assert.equal(mapsUrl("كوفي الواحة\nhttps://maps.app.goo.gl/AbC?g_st=ic").href, "https://maps.app.goo.gl/AbC?g_st=ic");
  assert.equal(mapsUrl("/maps/place/x", "https://www.google.com/").hostname, "www.google.com");
  for (const t of ["https://evil.com/maps", "https://google.com.evil.com/", "https://maps.app.goo.gl@evil.com/", "http://169.254.169.254/", "https://google.com:8080/", "نص"]) assert.equal(mapsUrl(t), null, t);
  assert.equal(mapsUrl("https://evil.com", "https://www.google.com/"), null);
  // رابط تطبيق الآيفون: رمز المكان فقط
  const id = "0x3e5f43348a67e24b:0xff45e502e1ceb7e2";
  const phone = `https://maps.google.com?ftid=${id}&entry=gps`;
  assert.deepEqual([parsePlace(phone), placeId(phone), placeId(phone.replaceAll(":0x", "%3A0x"))], [null, id, id]);
  assert.equal(parsePlace(`https://www.google.com/maps/place/X/@24.9,46.1,17z/data=!4m2!3m1!1s${id}`), null); // وسط الشاشة مو الدبوس
  const page = `["0x1:0x2","ثاني",[1.5,2.5]],["${id}","برج \\"خليفة\\" - دبي",[25.197197,55.274376],"1"]`;
  assert.deepEqual(pinInEmbed(page, id), { lat: 25.197197, lng: 55.274376 });
  assert.equal(pinInEmbed(page, "0x9:0x9"), null);
});

test("الحضور: الغياب والتأخير والساعات", () => {
  const row = (day, o = {}) => ({ id: day, day, in: "16:00", out: "23:00", here: false, minutes: 420, late: 0, edits: null, ...o });
  const e = {
    id: "1", name: "س", active: true, branch: "ف", place: true,
    shifts: [{ from: "2027-01-03", starts: "16:00", ends: "00:00", off: [5] }, { from: "2027-01-10", starts: null, ends: null, off: [] }],
    rows: [row("2027-01-02"), row("2027-01-04", { late: 5, breaks: [{ minutes: 30 }, { minutes: null }] }), row("2027-01-05", { late: 20 }), row("2027-01-05", { late: 200, minutes: 60 }), row("2027-01-06", { out: null, minutes: null })],
  };
  const days = daysOf(e, "2027-01", "2027-01-12");
  assert.equal(days[0].day, "2027-01-12");
  const state = Object.fromEntries(days.map((d) => [d.day.slice(8), d.state]));
  // قبل تحديد الدوام وبعد توقيفه ما فيه غياب، والجمعة 8 راحة
  assert.deepEqual([state["01"], state["02"], state["03"], state["07"], state["08"], state["09"], state["11"]], ["none", "present", "absent", "absent", "off", "absent", "none"]);
  assert.deepEqual(totalsOf(days), { present: 4, absent: 3, lateDays: 1, late: 20, minutes: 420 * 3 + 60, away: 30, forgot: 1 });
  assert.equal(daysOf(e, "2027-01", "2027-01-09")[0].state, "none"); // اليوم ما انتهى
  assert.equal(totalsOf(daysOf({ ...e, active: false }, "2027-01", "2027-01-12")).absent, 1);
  assert.deepEqual(["00:05", "12:00", "21:30"].map((t) => clock(t).replaceAll("\u00a0", " ")), ["12:05 ص", "12:00 م", "9:30 م"]);
  assert.deepEqual([0, 45, 60, 125].map((n) => duration(n).replaceAll("\u00a0", " ")), ["0 د", "45 د", "1 س", "2 س و5 د"]);
  assert.match(problemText("far", 340), /340\u00a0متر/);
  assert.match(problemText("far", 12400), /12.4\u00a0كم/);
  assert.equal(problemText(undefined), "");
});
