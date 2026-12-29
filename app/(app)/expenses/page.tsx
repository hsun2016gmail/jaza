import Link from "next/link";
import { addMonths, CATEGORIES, type Category } from "@/lib/accounts";
import { requireCan } from "@/lib/auth";
import { formatPrice } from "@/lib/money";
import { createClient } from "@/lib/supabase";
import { voidExpense } from "../accounts/actions";
import { monthParam, notReady, today } from "../accounts/data";
import { Confirm } from "../accounts/_ui/confirm";
import { MonthNav, Notice, NotReady } from "../accounts/_ui/parts";

type Expense = {
  id: string;
  category: Category;
  amount: number;
  note: string;
  business_day: string;
  created_by: string;
  created_by_name: string;
  voided_at: string | null;
  voided_by_name: string | null;
  void_reason: string | null;
  branch: { name: string };
};

/** Supabase يحدد 1000 سطر لكل طلب، فنقرأ لين تخلص عشان ما ينقص الإجمالي. */
async function readExpenses(month: string) {
  const db = await createClient();
  const all: Expense[] = [];
  for (;;) {
    const { data, error, count } = await db
      .from("expenses")
      .select("id, category, amount, note, business_day, created_by, created_by_name, voided_at, voided_by_name, void_reason, branch:branches(name)", { count: "exact" })
      .gte("business_day", `${month}-01`)
      .lt("business_day", `${addMonths(month, 1)}-01`)
      .order("business_day", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(all.length, all.length + 999)
      .overrideTypes<Expense[], { merge: false }>();
    if (notReady(error)) return null;
    if (error) throw new Error(`تعذر قراءة المصاريف: ${error.message}`);
    all.push(...data);
    if (data.length === 0 || all.length >= (count ?? Infinity)) return all;
  }
}

export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  const month = monthParam((await searchParams).month);
  const [me, expenses] = await Promise.all([requireCan("expenses"), readExpenses(month)]);
  if (!expenses) return <NotReady />;
  const now = today();
  const total = expenses.filter((e) => !e.voided_at).reduce((n, e) => n + e.amount, 0);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">المصاريف</h1>
        <Link href="/expenses/new" className="grid min-h-11 place-items-center rounded-xl bg-action px-4 font-bold text-white">
          أضف مصروفاً
        </Link>
      </div>
      <MonthNav path="/expenses" month={month} max={now.slice(0, 7)} />
      <p className="mt-4 flex justify-between gap-3 rounded-2xl border border-action bg-white p-4 font-bold">
        <span>{me.role === "owner" ? "إجمالي المصاريف" : `مصاريف ${me.branch.name}`}</span>
        <span>{formatPrice(total)}</span>
      </p>
      {expenses.length === 0 && <Notice>ما فيه مصاريف مسجّلة في هذا الشهر.</Notice>}
      <ul className="mt-3 grid items-start gap-2 sm:grid-cols-2">
        {expenses.map((e) => (
          <li key={e.id} className="rounded-2xl border border-line bg-white p-4">
            <p className={`flex justify-between gap-3 font-medium ${e.voided_at ? "text-muted line-through" : ""}`}>
              <span className="min-w-0 break-words">
                {CATEGORIES[e.category]}
                {e.note && `: ${e.note}`}
              </span>
              <span className="shrink-0 font-bold">{formatPrice(e.amount)}</span>
            </p>
            <p className="text-sm text-muted">
              {e.business_day.replaceAll("-", "/")}، {me.role === "owner" && `${e.branch.name}، `}
              {e.created_by_name}
            </p>
            {e.voided_at ? (
              <p className="text-sm break-words text-red-700">
                ملغي: {e.void_reason} ({e.voided_by_name})
              </p>
            ) : (
              (me.role === "owner" || (e.created_by === me.userId && e.business_day === now)) && (
                <Confirm
                  reason
                  label="إلغاء"
                  text="يبقى مكتوباً مع السبب واسمك، وما ينحسب."
                  submit="أكد الإلغاء"
                  action={voidExpense.bind(null, e.id, `/expenses?month=${month}`)}
                />
              )
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
