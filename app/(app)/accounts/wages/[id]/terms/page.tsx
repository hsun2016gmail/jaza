import { notFound } from "next/navigation";
import { addMonths, formatMonth } from "@/lib/accounts";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase";
import { Field, Select } from "../../../../manage/_ui/fields";
import { ActionForm } from "../../../../manage/_ui/form";
import { saveTerms } from "../../../actions";
import { monthParam, today } from "../../../data";

export default async function TermsPage({ params, searchParams }: PageProps<"/accounts/wages/[id]/terms">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const month = monthParam(query.month);
  const db = await createClient();
  const [, barber, pay] = await Promise.all([
    requireOwner(),
    db.from("barbers").select("name").eq("id", id).maybeSingle(),
    db.from("barber_pay").select("salary, percent_bp").eq("barber_id", id).order("from_month", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!barber.data) notFound();
  const now = today().slice(0, 7);
  const months = [...new Set([addMonths(now, 1), now, addMonths(now, -1), addMonths(now, -2), addMonths(now, -3), month])];
  return (
    <ActionForm title={`راتب ${barber.data.name}`} action={saveTerms.bind(null, id, month)} back={`/accounts/wages/${id}?month=${month}`}>
      <Field label="الراتب الشهري بالريال" name="salary" inputMode="decimal" defaultValue={pay.data?.salary ? pay.data.salary / 100 : ""} hint="اتركه فاضياً إذا على النسبة فقط." />
      <Field label="النسبة من مبيعاته %" name="percent" inputMode="decimal" defaultValue={pay.data?.percent_bp ? pay.data.percent_bp / 100 : ""} hint="مثل 40. اتركها فاضية إذا على الراتب فقط." />
      <Select
        label="يبدأ من شهر"
        name="from"
        defaultValue={month}
        options={months.map((m) => [m, formatMonth(m)])}
        hint="يسري على هذا الشهر وما بعده. الشهور اللي قبله واللي انصرفت ما تتغير."
      />
    </ActionForm>
  );
}
