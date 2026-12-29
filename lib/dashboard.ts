import { addDays } from "./day.ts";
import { summarize, type ReportSale } from "./report.ts";

export type DashboardSale = Pick<
  ReportSale,
  "branch_id" | "branch_name" | "barber_id" | "barber_name" | "payment" | "total" | "created_at" | "voided_at"
> & { business_day: string };
export type SoldItem = { service_name: string; qty: number; price: number };

const DAY = 24 * 3600e3;

/** نسبة التغير، أو null إذا ما فيه شيء نقارن به. */
export const change = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 100) : null);

/** أرقام اللوحة من عمليات آخر 14 يوماً. المقارنة لنفس الوقت، عشان ما نقارن يوماً ناقصاً بيوم كامل. */
export function dashboard(sales: DashboardSale[], today: string, now: Date) {
  const valid = sales.filter((s) => !s.voided_at);
  const sum = (list: DashboardSale[]) => list.reduce((t, s) => t + s.total, 0);
  const until = (days: number) => (s: DashboardSale) => Date.parse(s.created_at) <= now.getTime() - days * DAY;

  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i - 6);
    const list = valid.filter((s) => s.business_day === day);
    return { day, total: sum(list), count: list.length };
  });
  const from = days[0].day;
  const week = sales.filter((s) => s.business_day >= from);
  const lastWeek = valid.filter((s) => s.business_day >= addDays(from, -7) && s.business_day < from && until(7)(s));
  const todays = summarize(sales.filter((s) => s.business_day === today));
  const branches = new Map<string, { id: string; name: string; total: number }>();
  for (const s of valid.filter((x) => x.business_day === today)) {
    const b = branches.get(s.branch_id) ?? { id: s.branch_id, name: s.branch_name, total: 0 };
    b.total += s.total;
    branches.set(s.branch_id, b);
  }
  const weekly = summarize(week);
  return {
    today: todays,
    todayChange: change(todays.total, sum(valid.filter((s) => s.business_day === addDays(today, -1) && until(1)(s)))),
    days,
    week: weekly,
    weekChange: change(weekly.total, sum(lastWeek)),
    branches,
  };
}

/** الأكثر مبيعاً بالعدد. نفس المنتج باختيارات مختلفة ينجمع. */
export function topItems(items: SoldItem[], limit = 5) {
  const map = new Map<string, { name: string; qty: number; total: number }>();
  for (const i of items) {
    const x = map.get(i.service_name) ?? { name: i.service_name, qty: 0, total: 0 };
    x.qty += i.qty;
    x.total += i.qty * i.price;
    map.set(x.name, x);
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty || b.total - a.total).slice(0, limit);
}
