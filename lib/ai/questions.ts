import "server-only";
import { formatMonth } from "@/lib/accounts";
import type { Me } from "@/lib/auth";
import { formatDay } from "@/lib/day";
import { formatPrice } from "@/lib/money";
import { PAYMENTS, type Payment } from "@/lib/sales";
import { money } from "@/app/(app)/accounts/_ui/parts";
import { runTool, type ToolResult } from "./tools";

export type Answer = {
  title: string;
  /** الرقم المهم */
  main?: string;
  change?: { value: number | null; than: string; /** الزيادة شي سيئ، مثل المصاريف */ bad?: boolean };
  lines?: [string, string][];
  table?: { head: string[]; rows: string[][] };
  notes?: string[];
};

const NOT_READY: Answer = { title: "هذه المعلومة غير جاهزة", notes: ["ما تجهزت في قاعدة البيانات بعد."] };
const percent = (v: number | null) => (v === null ? "ما فيه مقارنة" : v === 0 ? "نفسه" : v > 0 ? `أعلى ${v}%` : `أقل ${-v}%`);
const missingNote = (names: string[]) => (names.length ? [`الرقم ناقص: ما تحدد راتب ${names.join("، ")}.`] : []);
const running = "الشهر ما انتهى: الراتب والإيجار محسوبان للشهر كامل، والمبيعات إلى الآن فقط.";

function sales(s: ToolResult<"get_sales_summary">): Answer {
  if (!s.count) return { title: `مبيعات ${s.period.name}`, main: formatPrice(0), notes: ["ما فيه مبيعات مسجلة في هذه الفترة."] };
  return {
    title: `مبيعات ${s.period.name}`,
    main: formatPrice(s.total),
    change: { value: s.change, than: s.period.than },
    lines: [
      ["العمليات", String(s.count)],
      ["متوسط العملية", formatPrice(s.average)],
      ...(Object.keys(PAYMENTS) as Payment[]).filter((p) => s.payments[p]).map((p): [string, string] => [PAYMENTS[p], formatPrice(s.payments[p])]),
      ...(s.voided.count ? [["ملغاة، وما انحسبت", `${s.voided.count} بقيمة ${formatPrice(s.voided.total)}`] as [string, string]] : []),
    ],
    table: s.workers.length ? { head: ["الموظف", "العمليات", "المبيعات"], rows: s.workers.slice(0, 10).map((w) => [w.name, String(w.count), formatPrice(w.total)]) } : undefined,
  };
}

function expenses(e: ToolResult<"get_expenses_summary">): Answer {
  return {
    title: `مصاريف ${e.period.name}`,
    main: formatPrice(e.total),
    change: e.count ? { value: e.change, than: e.period.than, bad: true } : undefined,
    lines: e.categories.map((c) => [c.name, formatPrice(c.total)]),
    table: e.branches.length > 1 ? { head: ["الفرع", "المصاريف"], rows: e.branches.map((b) => [b.name, formatPrice(b.total)]) } : undefined,
    notes: [e.count ? "هذه المصاريف المسجلة فقط، والرواتب والإيجار في الصافي." : "ما فيه مصاريف مسجلة في هذه الفترة."],
  };
}

function profit(p: ToolResult<"get_profit_summary">): Answer {
  if (!p) return NOT_READY;
  return {
    title: `صافي ${formatMonth(p.month)}`,
    main: money(p.net),
    lines: [["المبيعات", money(p.sales)], ["الرواتب والنسب", money(-p.wages)], ["الإيجار والثابت", money(-p.fixed)], ["المصاريف", money(-p.expenses)]],
    table: p.branches.length > 1 ? { head: ["الفرع", "المبيعات", "الصافي"], rows: p.branches.map((b) => [b.name, money(b.sales), money(b.net)]) } : undefined,
    notes: [...(p.complete ? [] : [running]), ...missingNote(p.missing)],
  };
}

function branches(c: ToolResult<"get_branch_comparison">): Answer {
  return {
    title: `الفروع، ${c.period.name}`,
    table: { head: ["الفرع", "المبيعات", "التغير", "العمليات", "المتوسط"], rows: c.branches.map((b) => [b.name, formatPrice(b.total), percent(b.change), String(b.count), formatPrice(b.average)]) },
    notes: [`التغير مقابل ${c.period.than}.`],
  };
}

function dues(d: ToolResult<"get_wages_due">): Answer {
  if (!d) return NOT_READY;
  return {
    title: `مستحقات الموظفين، ${formatMonth(d.month)}`,
    main: formatPrice(d.due),
    table: d.workers.length ? { head: ["الموظف", "الصافي", "السلف", "الحالة"], rows: d.workers.map((w) => [w.name, money(w.net), formatPrice(w.advances), w.paid ? "انصرف" : "باقي"]) } : undefined,
    notes: [...missingNote(d.missing), "هذه رواتب ونسب الموظفين بعد السلف والخصومات."],
  };
}

function debts(d: ToolResult<"get_customer_debts">): Answer {
  if (!d) return NOT_READY;
  if (!d.count) return { title: "ديون العملاء", notes: ["ما فيه ديون مفتوحة مسجّلة."] };
  return {
    title: "ديون العملاء",
    main: formatPrice(d.total),
    lines: d.late ? [["فات موعد سداده", formatPrice(d.late)]] : undefined,
    table: { head: ["العميل", "الباقي", "المتأخر", "الفرع"], rows: d.customers.map((c) => [c.name, formatPrice(c.balance), c.late ? formatPrice(c.late) : "لا", c.branch]) },
    notes: d.count > d.customers.length ? [`أعلى ${d.customers.length} من ${d.count} عميل.`] : undefined,
  };
}

function tasks(t: ToolResult<"get_tasks">): Answer {
  if (!t) return NOT_READY;
  return {
    title: "المهام",
    main: `${t.open.length} مفتوحة`,
    table: t.open.length ? { head: ["المهمة", "على مين", "الموعد"], rows: t.open.slice(0, 30).map((x) => [x.title, x.who, x.due_day ? `${x.late ? "متأخرة، " : ""}${formatDay(x.due_day)}` : "بدون موعد"]) } : undefined,
    notes: [`تمت في آخر 7 أيام: ${t.done}.`],
  };
}

const items = (t: ToolResult<"get_top_items">): Answer => ({
  title: `الأكثر مبيعاً، ${t.period.name}`,
  table: t.items.length ? { head: ["المنتج أو الخدمة", "العدد", "المبلغ"], rows: t.items.map((i) => [i.name, String(i.qty), formatPrice(i.total)]) } : undefined,
  notes: t.items.length ? undefined : ["ما فيه منتجات أو خدمات مسجلة مع مبيعات هذه الفترة."],
});

const report = (name: "today" | "week" | "month") => async (me: Me) => {
  const [s, e, b, t] = await Promise.all([
    runTool("get_sales_summary", { period: name }, me),
    runTool("get_expenses_summary", { period: name }, me),
    runTool("get_branch_comparison", { period: name }, me),
    runTool("get_top_items", { period: name }, me),
  ]);
  return [sales(s), ...(b.branches.length > 1 ? [branches(b)] : []), items(t), expenses(e), ...(name === "month" ? [profit(await runTool("get_profit_summary", { month: name }, me))] : [])];
};

/** الأسئلة الجاهزة. كلها تمر من نفس الأدوات. */
export const QUESTIONS: Record<string, { text: string; ask: (me: Me) => Promise<Answer[]> }> = {
  today: { text: "كم مبيعات اليوم؟", ask: async (me) => [sales(await runTool("get_sales_summary", { period: "today" }, me)), items(await runTool("get_top_items", { period: "today" }, me))] },
  month: { text: "كم مبيعات الشهر؟", ask: async (me) => [sales(await runTool("get_sales_summary", { period: "month" }, me))] },
  expenses: { text: "وين راحت المصاريف؟", ask: async (me) => [expenses(await runTool("get_expenses_summary", { period: "month" }, me))] },
  profit: { text: "كم صافي الشهر؟", ask: async (me) => [profit(await runTool("get_profit_summary", { month: "month" }, me))] },
  last: { text: "كيف كان الشهر الماضي؟", ask: async (me) => [profit(await runTool("get_profit_summary", { month: "last_month" }, me)), sales(await runTool("get_sales_summary", { period: "last_month" }, me))] },
  branches: { text: "أي فرع أفضل؟", ask: async (me) => [branches(await runTool("get_branch_comparison", { period: "month" }, me))] },
  dues: { text: "كم باقي للموظفين؟", ask: async (me) => [dues(await runTool("get_wages_due", { month: "month" }, me)), dues(await runTool("get_wages_due", { month: "last_month" }, me))] },
  debts: { text: "مين عليه ديون؟", ask: async (me) => [debts(await runTool("get_customer_debts", {}, me))] },
  tasks: { text: "وش المهام المفتوحة؟", ask: async (me) => [tasks(await runTool("get_tasks", {}, me))] },
  "report-today": { text: "تقرير اليوم", ask: report("today") },
  "report-week": { text: "تقرير الأسبوع", ask: report("week") },
  "report-month": { text: "تقرير الشهر", ask: report("month") },
};
