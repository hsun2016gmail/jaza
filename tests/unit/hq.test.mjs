import assert from "node:assert/strict";
import { test } from "node:test";
import { addPeriod, followUp, parseCode, platformStats, sortTickets, startOf, statusOf, statusText, ticketStatus } from "../../lib/hq.ts";

const sub = (o = {}) => ({ id: "a", name: "كوفي", owner_name: "سعد", branches: 1, items: 3, created_at: "2026-12-01T10:00:00Z", trial_last_day: "2027-01-20", suspended: false, subscribed: false, today: "2027-01-10", last_sale: "2027-01-10", sales_7: 5, ...o });

test("حالة المشترك", () => {
  const cases = [
    [{}, "trial", "تجربة حتى 2027/01/20"], [{ trial_last_day: "2027-01-10" }, "trial", "تجربة حتى 2027/01/10"],
    [{ trial_last_day: "2027-01-09" }, "ended", "انتهت التجربة"], [{ subscribed: true }, "active", "مشترك حتى 2027/01/20"],
    [{ subscribed: true, trial_last_day: "2027-01-09" }, "ended", "انتهى الاشتراك"], [{ trial_last_day: null }, "active", "بدون مدة"],
    [{ suspended: true }, "suspended", "تجربة حتى 2027/01/20"],
  ];
  for (const [o, status, text] of cases) assert.deepEqual([statusOf(sub(o)), statusText(sub(o))], [status, text]);
});

test("المتابعة: أهم سبب، ورسالة باسم المشترك", () => {
  const why = (o) => followUp(sub(o))?.reason ?? null;
  assert.equal(why({}), null);
  assert.equal(why({ trial_last_day: "2027-01-13" }), "ينتهي وقت تجربته بعد 3 أيام");
  assert.equal(why({ trial_last_day: "2027-01-14" }), null);
  assert.equal(why({ trial_last_day: "2027-01-17", subscribed: true }), "ينتهي اشتراكه بعد 7 أيام");
  assert.equal(why({ trial_last_day: "2027-01-10" }), "ينتهي وقت تجربته اليوم");
  assert.equal(why({ trial_last_day: "2027-01-08" }), "انتهى وقت تجربته قبل يومين");
  assert.equal(why({ trial_last_day: "2026-12-01" }), null); // قديم
  assert.equal(why({ items: 0 }), "ما كمّل التجهيز: بدون خدمات أو منتجات");
  assert.equal(why({ last_sale: null }), "جهّز النظام وما سجّل أي بيع");
  assert.equal(why({ last_sale: "2027-01-07" }), "ما سجّل بيعاً من 3 أيام");
  assert.equal(why({ last_sale: "2027-01-08" }), null);
  assert.equal(why({ suspended: true, items: 0 }), null);
  assert.match(followUp(sub({ trial_last_day: "2027-01-08" })).message, /^السلام عليكم سعد، معك كاشير جازة\. انتهت فترة تجربتك في كوفي/);
});

test("الأرقام: المحصّل والمتكرر والتحويل", () => {
  const pay = (org_id, amount, months, paid_on, until, voided = false) => ({ org_id, amount, months, paid_on, until, voided });
  const list = [sub(), sub({ id: "b", subscribed: true }), sub({ id: "c", subscribed: true }), sub({ id: "d", trial_last_day: "2027-01-01" }), sub({ id: "e", subscribed: true, trial_last_day: "2027-01-01", sales_7: 0, created_at: "2026-12-31T22:00:00Z" })];
  const s = platformStats(list, [
    pay("b", 9900, 1, "2027-01-05", "2027-02-05"), pay("b", 5000, 1, "2026-12-05", "2027-01-05"), pay("c", 120000, 12, "2027-01-02", "2028-01-02"),
    pay("c", 77700, 1, "2027-01-02", "2029-01-02", true), pay("e", 9900, 1, "2026-12-01", "2027-01-01"),
  ], "2027-01-10");
  assert.deepEqual(s.count, { active: 2, trial: 1, ended: 2, suspended: 0 });
  assert.equal(s.mrr, 9900 + 10000); // السنوي مقسوم على 12، والمنتهي والملغى ما ينحسبون
  assert.equal(s.total, 144800);
  assert.deepEqual(s.months.slice(0, 2), [{ month: "2027-01", income: 129900, joined: 1 }, { month: "2026-12", income: 14900, joined: 4 }]);
  assert.deepEqual([s.converted, s.decided, s.used], [3, 4, 4]);
});

test("التمديد: من آخر يوم باقي، ونهاية الشهر صحيحة", () => {
  assert.deepEqual([addPeriod("2027-01-31", 1), addPeriod("2027-12-15", 3), addPeriod("2028-02-29", 12)], ["2027-02-28", "2028-03-15", "2029-02-28"]);
  assert.deepEqual([startOf(sub()), startOf(sub({ trial_last_day: "2027-01-01" })), startOf(sub({ trial_last_day: null }))], ["2027-01-20", "2027-01-10", "2027-01-10"]);
});

test("كود المسوّق", () => {
  assert.deepEqual([parseCode(" Ahmed10 "), parseCode("ab"), parseCode("احمد"), parseCode("a b c"), parseCode("undefined&x=1")], ["ahmed10", null, null, null, null]);
});

test("التذاكر: ترتيبها وحالتها", () => {
  const t = (id, o = {}) => ({ id, closed: false, answered: false, priority: "normal", created_at: "2027-01-01", updated_at: "2027-01-05", ...o });
  const list = [t("مغلقة", { closed: true, priority: "critical" }), t("رددنا", { answered: true, priority: "critical" }), t("جديدة"), t("أقدم", { updated_at: "2027-01-02" }), t("حرجة", { priority: "critical" }), t("مغلقة أحدث", { closed: true, updated_at: "2027-01-09" })];
  assert.deepEqual(sortTickets(list).map((x) => x.id), ["حرجة", "أقدم", "جديدة", "رددنا", "مغلقة أحدث", "مغلقة"]);
  assert.deepEqual(sortTickets([{ id: "a", closed: true, created_at: "1" }, { id: "b", closed: false, created_at: "1" }]).map((x) => x.id), ["b", "a"]); // قبل ملف التذاكر
  const cases = [[{}, "وصلتنا", "تنتظر ردك"], [{ assignee: "x" }, "قيد المتابعة", "تنتظر ردك"], [{ assignee: "x", answered: true }, "وصل الرد", "ننتظر المشترك"], [{ closed: true, answered: true }, "انحلّت", "انحلّت"]];
  for (const [o, shop, hq] of cases) assert.deepEqual([ticketStatus(t("a", o)), ticketStatus(t("a", o), true)], [shop, hq]);
});
