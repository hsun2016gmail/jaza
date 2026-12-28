import { notFound } from "next/navigation";
import { addMonths, formatMonth, PERIODS, type Period } from "@/lib/accounts";
import { requireOwner } from "@/lib/auth";
import { formatPrice } from "@/lib/money";
import { createClient } from "@/lib/supabase";
import { Select } from "../../../manage/_ui/fields";
import { ActionForm } from "../../../manage/_ui/form";
import { endFixed } from "../../actions";
import { today } from "../../data";

export default async function EditFixed({ params }: PageProps<"/accounts/fixed/[id]">) {
  const { id } = await params;
  const db = await createClient();
  const [{ data }] = await Promise.all([
    db.from("fixed_costs").select("name, amount, months, start_month, end_month, branch:branches(name)").eq("id", id).maybeSingle(),
    requireOwner(),
  ]);
  if (!data) notFound();
  const start = data.start_month.slice(0, 7);
  const end = data.end_month?.slice(0, 7) ?? "";
  const now = today().slice(0, 7);
  const months = [];
  for (let m = start > now ? start : now; m >= start && months.length < 36; m = addMonths(m, -1)) months.push(m);
  if (end >= start && !months.includes(end)) months.unshift(end);
  return (
    <ActionForm title={data.name} action={endFixed.bind(null, id)} back="/accounts/fixed">
      <p className="leading-7">
        {(data.branch as unknown as { name: string }).name}، {formatPrice(data.amount)} {PERIODS[data.months as Period]}، من {formatMonth(start)}
      </p>
      <Select
        label="آخر شهر ينحسب"
        name="end"
        defaultValue={end}
        options={[["", "مستمر"], ...months.map((m): [string, string] => [m, formatMonth(m)]), [addMonths(start, -1), "سجّلته بالغلط، لا تحسبه أبداً"]]}
        hint="لو تغيّر الإيجار: حدد آخر شهر للقديم هنا، ثم أضف الجديد."
      />
    </ActionForm>
  );
}
