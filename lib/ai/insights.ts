import { CATEGORIES, formatMonth, totals, type Category, type MonthReport } from "../accounts.ts";
import type { DashboardSale } from "../dashboard.ts";
import { addDays } from "../day.ts";
import { formatPrice } from "../money.ts";

export type AiExpense = { branch_id: string; category: Category; amount: number; business_day: string };
export type Insight = { kind: "alert" | "good" | "tip"; title: string; text: string; href?: string };
export type Facts = {
  today: string;
  /** آخر 28 يوماً مكتملة، ومعها اليوم */
  sales: DashboardSale[];
  /** آخر 60 يوماً، بدون الملغي */
  expenses: AiExpense[];
  month: MonthReport | null;
  lastMonth: MonthReport | null;
  /** أسماء الأصناف الناقصة */
  low: string[];
  /** المهام المفتوحة اللي فات موعدها */
  lateTasks?: { title: string; who: string }[];
  /** المبالغ اللي فات موعد سدادها */
  lateDebts?: { name: string; late: number }[];
};

const sum = (list: { total: number }[]) => list.reduce((n, s) => n + s.total, 0);
const drop = (now: number, before: number) => Math.round(((before - now) / before) * 100);
const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

/**
 * تنبيهات واقتراحات بقواعد ثابتة من أرقام المنشأة، بدون أي تخمين.
 * كل قاعدة تسكت إذا البيانات ما تكفي، فغياب التنبيه مع enough = false ما يعني أن الأمور تمام.
 */
export function insightsOf({ today, sales, expenses, month, lastMonth, low, lateTasks = [], lateDebts = [] }: Facts): { enough: boolean; list: Insight[] } {
  const list: Insight[] = [];
  const add = (kind: Insight["kind"], title: string, text: string, href?: string) => list.push({ kind, title, text, href });
  const inDays = <T extends { business_day: string }>(rows: T[], from: number, to: number) => rows.filter((r) => r.business_day >= addDays(today, -from) && r.business_day <= addDays(today, -to));
  const valid = sales.filter((s) => !s.voided_at);

  // المبيعات: 7 أيام مكتملة مقابل اللي قبلها
  const [week, before] = [inDays(valid, 7, 1), inDays(valid, 14, 8)];
  const openDays = (rows: DashboardSale[]) => new Set(rows.map((s) => s.business_day)).size;
  const enough = openDays(before) >= 4;
  if (enough) {
    const [now, was] = [sum(week), sum(before)];
    const by = drop(now, was);
    const average = (rows: DashboardSale[]) => (rows.length ? Math.round(sum(rows) / rows.length) : 0);
    const why = `العمليات ${before.length} ثم ${week.length}، ومتوسط العملية ${formatPrice(average(before))} ثم ${formatPrice(average(week))}.`;
    if (by >= 15) add("alert", `المبيعات نزلت ${by}%`, `${formatPrice(now)} في آخر 7 أيام مكتملة، وقبلها ${formatPrice(was)}. ${why}`, "/report");
    if (by <= -15) add("good", `المبيعات ارتفعت ${-by}%`, `${formatPrice(now)} في آخر 7 أيام مكتملة، وقبلها ${formatPrice(was)}. ${why}`);
    const branches = Map.groupBy(before, (s) => s.branch_id);
    if (branches.size > 1)
      for (const [id, rows] of branches) {
        const mine = sum(week.filter((s) => s.branch_id === id));
        const down = drop(mine, sum(rows));
        if (down >= 25 && openDays(rows) >= 4 && down > by) add("alert", `${rows[0].branch_name} نزل ${down}%`, `${formatPrice(mine)} في آخر 7 أيام مكتملة، وقبلها ${formatPrice(sum(rows))}.`, "/report");
      }
  }

  // الإلغاءات
  const all = inDays(sales, 7, 1);
  const voided = all.filter((s) => s.voided_at);
  if (voided.length >= 3 && voided.length / all.length >= 0.05)
    add("alert", `عمليات ملغاة كثيرة: ${voided.length}`, `من ${all.length} عملية في آخر 7 أيام، وقيمتها ${formatPrice(sum(voided))}. راجع أسبابها.`, "/report/review");

  // المصاريف: 30 يوماً مقابل اللي قبلها
  const [spent, spentBefore] = [inDays(expenses, 29, 0), inDays(expenses, 59, 30)];
  const amount = (rows: AiExpense[]) => rows.reduce((n, e) => n + e.amount, 0);
  if (spentBefore.length >= 3 && amount(spent) - amount(spentBefore) >= 20_000 && -drop(amount(spent), amount(spentBefore)) >= 25) {
    const of = (rows: AiExpense[], c: Category) => amount(rows.filter((e) => e.category === c));
    const [top] = (Object.keys(CATEGORIES) as Category[]).toSorted((a, b) => of(spent, b) - of(spentBefore, b) - (of(spent, a) - of(spentBefore, a)));
    add("alert", `المصاريف زادت ${-drop(amount(spent), amount(spentBefore))}%`, `${formatPrice(amount(spent))} في آخر 30 يوماً، وقبلها ${formatPrice(amount(spentBefore))}. أكبر زيادة في ${CATEGORIES[top]}: ${formatPrice(of(spentBefore, top))} ثم ${formatPrice(of(spent, top))}.`, "/expenses");
  }

  // الشهر الماضي والرواتب
  if (lastMonth) {
    const t = totals(lastMonth.branches);
    const name = formatMonth(lastMonth.month);
    if (t.sales > 0 && t.net < 0) add("alert", `${name} طلع بخسارة`, `المبيعات ${formatPrice(t.sales)}، والمصاريف والرواتب والإيجار ${formatPrice(t.sales - t.net)}.`, `/accounts?month=${lastMonth.month.slice(0, 7)}`);
    const due = lastMonth.workers.filter((w) => w.has_terms && !w.payroll_id && w.net > 0);
    if (due.length) add("alert", `رواتب ما انصرفت: ${due.length}`, `${name}، بمجموع ${formatPrice(due.reduce((n, w) => n + w.net, 0))}: ${due.map((w) => w.name).join("، ")}.`, `/accounts/wages?month=${lastMonth.month.slice(0, 7)}`);
  }
  if (lateDebts.length)
    add("alert", `ديون فات موعدها: ${formatPrice(lateDebts.reduce((n, d) => n + d.late, 0))}`, `على ${lateDebts.slice(0, 3).map((d) => `${d.name} (${formatPrice(d.late)})`).join("، ")}${lateDebts.length > 3 ? "، وغيرهم" : ""}.`, "/debts");
  if (lateTasks.length) add("alert", `مهام متأخرة: ${lateTasks.length}`, `${lateTasks.slice(0, 3).map((t) => `${t.title} (${t.who})`).join("، ")}${lateTasks.length > 3 ? "، وغيرها" : ""}.`, "/tasks");
  if (low.length) add("alert", `أصناف قاربت تخلص: ${low.length}`, `${low.slice(0, 5).join("، ")}${low.length > 5 ? "، وغيرها" : ""}.`, "/stock");

  // نواقص تخلي الصافي غير صحيح
  const missing = month?.workers.filter((w) => !w.has_terms) ?? [];
  if (missing.length) add("tip", "كمّل الرواتب عشان يصدق الصافي", `ما تحدد راتب ${missing.map((w) => w.name).join("، ")}.`, "/accounts/wages");
  if (month && valid.length >= 20 && !spent.length) add("tip", "سجّل مصاريفك", "ما فيه أي مصروف مسجّل في آخر 30 يوماً، فالصافي عندك أعلى من الواقع.", "/expenses/new");

  // فرص، من 28 يوماً مكتملة
  const four = inDays(valid, 28, 1);
  if (openDays(four) >= 20) {
    const weekday = DAYS.map((name, i) => ({ name, total: sum(four.filter((s) => new Date(`${s.business_day}T00:00:00Z`).getUTCDay() === i)) / 4 }));
    const open = weekday.filter((d) => d.total > 0).toSorted((a, b) => a.total - b.total);
    const [weak, best, average] = [open[0], open.at(-1)!, open.reduce((n, d) => n + d.total, 0) / open.length];
    if (weak.total < average * 0.7) add("tip", `نشّط يوم ${weak.name}`, `متوسطه ${formatPrice(Math.round(weak.total))}، وأقوى يوم عندك ${best.name} بمتوسط ${formatPrice(Math.round(best.total))}. جرّب عرضاً أو باقة في هذا اليوم فقط، وقارن بعد أسبوعين.`);
  }
  if (four.length >= 50) add("tip", "ارفع متوسط العملية", `متوسطها ${formatPrice(Math.round(sum(four) / four.length))}. لو زاد ريالين بنفس عدد العمليات، يطلع لك ${formatPrice(four.length * 200)} زيادة كل 28 يوماً. اقترح إضافة مع كل طلب.`);
  return { enough, list };
}
