import { formatMonth, PERIODS, type Period } from "@/lib/accounts";
import { requireOwner } from "@/lib/auth";
import { formatPrice } from "@/lib/money";
import { createClient } from "@/lib/supabase";
import { List } from "../../manage/_ui/list";
import { notReady, today } from "../data";
import { NotReady } from "../_ui/parts";

type Fixed = { id: string; name: string; amount: number; months: Period; start_month: string; end_month: string | null; branch: { name: string } };

export default async function FixedPage() {
  const db = await createClient();
  const [{ data, error }] = await Promise.all([
    db
      .from("fixed_costs")
      .select("id, name, amount, months, start_month, end_month, branch:branches(name)")
      .order("created_at", { ascending: false })
      .overrideTypes<Fixed[], { merge: false }>(),
    requireOwner(),
  ]);
  if (notReady(error)) return <NotReady />;
  if (error) throw new Error(`تعذر قراءة الإيجار: ${error.message}`);
  const now = `${today().slice(0, 7)}-01`;
  return (
    <>
      <List
        title="الإيجار والثابت"
        href="/accounts/fixed"
        add="أضف"
        empty="أضف إيجار كل فرع، وأي مبلغ ثابت مثل الإنترنت. يتوزع على شهوره تلقائياً."
        rows={data
          .filter((f) => !f.end_month || f.end_month >= f.start_month) // المسجّل بالغلط ما يظهر
          .map((f) => ({
            id: f.id,
            title: `${f.name}، ${f.branch.name}`,
            note: `${PERIODS[f.months]}، من ${formatMonth(f.start_month)}${f.end_month ? ` إلى ${formatMonth(f.end_month)}` : ""}`,
            side: formatPrice(f.amount),
            active: !f.end_month || f.end_month >= now,
          }))}
      />
      <p className="mt-4 text-sm leading-6 text-muted">إيجار 60,000 كل سنة ينحسب 5,000 كل شهر.</p>
    </>
  );
}
