import { addMonths, formatMonth } from "../accounts.ts";
import { addDays, formatDay } from "../day.ts";

export const PERIODS = ["today", "yesterday", "week", "month", "last_month"] as const;
export type Period = (typeof PERIODS)[number];
export type Range = { from: string; to: string };

const DAY = 24 * 3600e3;
const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

/** حدود الفترة والفترة اللي قبلها بنفس الطول، عشان ما نقارن شهراً ناقصاً بشهر كامل. */
export function periodOf(period: Period, today: string): Range & { name: string; before: Range; than: string } {
  const month = today.slice(0, 7);
  if (period === "month") {
    const last = addMonths(month, -1);
    const end = addDays(`${month}-01`, -1);
    const same = `${last}-${today.slice(8)}`;
    return { from: `${month}-01`, to: today, name: formatMonth(month), before: { from: `${last}-01`, to: same < end ? same : end }, than: "نفس الأيام من الشهر الماضي" };
  }
  if (period === "last_month") {
    const [last, older] = [addMonths(month, -1), addMonths(month, -2)];
    return { from: `${last}-01`, to: addDays(`${month}-01`, -1), name: formatMonth(last), before: { from: `${older}-01`, to: addDays(`${last}-01`, -1) }, than: "الشهر اللي قبله" };
  }
  if (period === "week") {
    const from = addDays(today, -6);
    return { from, to: today, name: "آخر 7 أيام", before: { from: addDays(from, -7), to: addDays(from, -1) }, than: "السبعة أيام اللي قبلها" };
  }
  const day = period === "today" ? today : addDays(today, -1);
  return { from: day, to: day, name: formatDay(day), before: { from: addDays(day, -7), to: addDays(day, -7) }, than: "نفس اليوم من الأسبوع الماضي" };
}

/** اليوم الجاري ما اكتمل، فنوقف المقارنة عند نفس الساعة. */
export function sameTime(p: { to: string; before: Range }, today: string, now: Date) {
  const cut = p.to === today ? now.getTime() - between(p.before.to, p.to) * DAY : Infinity;
  return (s: { created_at: string }) => Date.parse(s.created_at) <= cut;
}
