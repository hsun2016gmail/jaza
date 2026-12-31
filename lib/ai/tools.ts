import "server-only";
import { z } from "zod";
import { addMonths, CATEGORIES, totals } from "@/lib/accounts";
import type { Me } from "@/lib/auth";
import { change, topItems } from "@/lib/dashboard";
import { businessDay } from "@/lib/day";
import { can } from "@/lib/permissions";
import { summarize } from "@/lib/report";
import { readDebts } from "@/app/(app)/debts/data";
import { readItems } from "@/app/(app)/home/data";
import { readTasks, whoOf } from "@/app/(app)/tasks/data";
import { activeBranches, expensesIn, monthReport, salesIn } from "./data";
import { periodOf, PERIODS, sameTime } from "./period";

/**
 * أدوات المدير الذكي: الطريق الوحيد لبيانات المنشأة. كل المبالغ بالهللة.
 * - المنشأة من جلسة المستخدم فقط، وما فيه أداة تستقبل رقم منشأة.
 * - runTool يفحص الصلاحية والمدخلات قبل التنفيذ، وRLS تفرضها مرة ثانية في قاعدة البيانات.
 */
type Context = { me: Me; today: string; now: Date };
type Tool<S extends z.ZodType, R> = { description: string; input: S; allow: (me: Me) => boolean; run: (input: z.output<S>, c: Context) => Promise<R> };
const tool = <S extends z.ZodType, R>(t: Tool<S, R>) => t;

const period = z.strictObject({ period: z.enum(PERIODS) });
const month = z.strictObject({ month: z.enum(["month", "last_month"]) });
const owner = (me: Me) => me.role === "owner";
const monthOf = (m: "month" | "last_month", today: string) => addMonths(today.slice(0, 7), m === "month" ? 0 : -1);

export const TOOLS = {
  get_sales_summary: tool({
    description: "مبيعات فترة: الإجمالي وعدد العمليات والمتوسط وطرق الدفع والموظفون والملغي، مقارنة بالفترة السابقة لنفس الوقت",
    input: period,
    allow: (me) => can(me, "report"),
    async run({ period }, { today, now }) {
      const p = periodOf(period, today);
      const [sales, old] = await Promise.all([salesIn(p), salesIn(p.before)]);
      const s = summarize(sales);
      const before = summarize(old.filter(sameTime(p, today, now)));
      return {
        period: p, total: s.total, count: s.count, average: s.count ? Math.round(s.total / s.count) : 0, payments: s.payments,
        workers: s.barbers.map(({ name, count, total }) => ({ name, count, total })), voided: { count: s.voided.length, total: s.voidedTotal },
        before: { total: before.total, count: before.count }, change: change(s.total, before.total),
      };
    },
  }),
  get_expenses_summary: tool({
    description: "المصاريف المسجلة في فترة حسب النوع والفرع، مقارنة بالفترة السابقة. ما تشمل الرواتب والإيجار",
    input: period,
    allow: (me) => can(me, "expenses"),
    async run({ period }, { today }) {
      const p = periodOf(period, today);
      const [now, old] = await Promise.all([expensesIn(p), expensesIn(p.before)]);
      const sum = (rows: { amount: number }[]) => rows.reduce((n, e) => n + e.amount, 0);
      const group = (key: (e: (typeof now)[number]) => string) => [...Map.groupBy(now, key)].map(([name, rows]) => ({ name, total: sum(rows) })).toSorted((a, b) => b.total - a.total);
      return { period: p, total: sum(now), count: now.length, categories: group((e) => CATEGORIES[e.category]), branches: group((e) => e.branch.name), before: sum(old), change: change(sum(now), sum(old)) };
    },
  }),
  get_profit_summary: tool({
    description: "صافي شهر: المبيعات ناقص المصاريف والرواتب والنسب والإيجار. missing: موظفون بدون راتب محدد، فالصافي ناقص",
    input: month,
    allow: owner,
    async run({ month }, { today }) {
      const report = await monthReport(monthOf(month, today));
      if (!report) return null;
      return {
        month: report.month, complete: month === "last_month", ...totals(report.branches),
        branches: report.branches.map((b) => ({ name: b.name, ...totals([b]) })), missing: report.workers.filter((w) => !w.has_terms).map((w) => w.name),
      };
    },
  }),
  get_branch_comparison: tool({
    description: "مقارنة الفروع النشطة في فترة: المبيعات والعمليات والمتوسط والتغير",
    input: period,
    allow: owner,
    async run({ period }, { today, now }) {
      const p = periodOf(period, today);
      const [branches, sales, old] = await Promise.all([activeBranches(), salesIn(p), salesIn(p.before)]);
      const same = old.filter(sameTime(p, today, now));
      return {
        period: p,
        branches: branches
          .map((b) => {
            const s = summarize(sales.filter((x) => x.branch_id === b.id));
            return { name: b.name, total: s.total, count: s.count, average: s.count ? Math.round(s.total / s.count) : 0, change: change(s.total, summarize(same.filter((x) => x.branch_id === b.id)).total) };
          })
          .toSorted((a, b) => b.total - a.total),
      };
    },
  }),
  get_wages_due: tool({
    description: "المستحقات على المنشأة للموظفين في شهر: الصافي بعد السلف والخصومات، ومن انصرف له",
    input: month,
    allow: owner,
    async run({ month }, { today }) {
      const report = await monthReport(monthOf(month, today));
      if (!report) return null;
      const workers = report.workers.filter((w) => w.has_terms).map((w) => ({ name: w.name, net: w.net, advances: w.advances, paid: !!w.payroll_id }));
      return { month: report.month, complete: month === "last_month", due: workers.filter((w) => !w.paid).reduce((n, w) => n + w.net, 0), workers, missing: report.workers.filter((w) => !w.has_terms).map((w) => w.name) };
    },
  }),
  get_top_items: tool({
    description: "الأكثر مبيعاً من بداية فترة إلى الآن، بالعدد والمبلغ",
    input: z.strictObject({ period: z.enum(["today", "week", "month"]) }),
    allow: (me) => can(me, "report"),
    async run({ period }, { today }) {
      const p = periodOf(period, today);
      return { period: p, items: topItems(await readItems(p.from), 5) };
    },
  }),
  get_customer_debts: tool({
    description: "ديون العملاء المسجلة: الباقي على كل عميل، والمتأخر عن موعد السداد. ما تدخل في المبيعات",
    input: z.strictObject({}),
    allow: owner,
    async run() {
      const debts = (await readDebts())?.filter((d) => d.balance > 0);
      if (!debts) return null;
      return {
        total: debts.reduce((n, d) => n + d.balance, 0), late: debts.reduce((n, d) => n + d.late, 0), count: debts.length,
        customers: debts.slice(0, 30).map(({ name, branch, balance, late }) => ({ name, branch, balance, late })),
      };
    },
  }),
  get_tasks: tool({
    description: "المهام المفتوحة ومين عليه كل مهمة، والمتأخرة، وعدد اللي تمت آخر 7 أيام",
    input: z.strictObject({}),
    allow: owner,
    async run(_, { today }) {
      const tasks = await readTasks();
      if (!tasks) return null;
      const open = tasks.filter((t) => !t.done_at);
      return { open: open.map((t) => ({ title: t.title, who: whoOf(t), due_day: t.due_day, late: !!t.due_day && t.due_day < today })), done: tasks.length - open.length };
    },
  }),
} as const;
export type ToolName = keyof typeof TOOLS;
export type ToolResult<N extends ToolName> = Awaited<ReturnType<(typeof TOOLS)[N]["run"]>>;

export class ToolError extends Error {}

/** ينفّذ أداة لمستخدم. المدخلات من أي مصدر، حتى الذكاء الاصطناعي، تنفحص هنا. */
export async function runTool<N extends ToolName>(name: N, input: unknown, me: Me): Promise<ToolResult<N>> {
  const t = (Object.hasOwn(TOOLS, name) ? TOOLS[name] : null) as Tool<z.ZodType, ToolResult<N>> | null;
  if (!t) throw new ToolError("أداة غير معروفة");
  if (!t.allow(me)) throw new ToolError("ما عندك صلاحية لهذه المعلومة");
  const parsed = t.input.safeParse(input);
  if (!parsed.success) throw new ToolError("طلب غير صحيح");
  const now = new Date();
  return t.run(parsed.data, { me, now, today: businessDay(now, me.org.timezone, me.org.day_start_hour) });
}
