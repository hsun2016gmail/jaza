import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { addDays } from "@/lib/day";
import { addMonths } from "@/lib/accounts";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase";
import { Field, Select } from "../../../../manage/_ui/fields";
import { ActionForm } from "../../../../manage/_ui/form";
import { addAdjustment } from "../../../actions";
import { monthParam, today } from "../../../data";

export default async function AddAdjustment({ params, searchParams }: PageProps<"/accounts/wages/[id]/add">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const month = monthParam(query.month);
  const db = await createClient();
  const [, barber] = await Promise.all([requireOwner(), db.from("barbers").select("name").eq("id", id).maybeSingle()]);
  if (!barber.data) notFound();
  const now = today();
  const day = now.startsWith(month) ? now : addDays(`${addMonths(month, 1)}-01`, -1);
  return (
    <ActionForm title={`سلفة أو خصم على ${barber.data.name}`} action={addAdjustment.bind(null, id)} back={`/accounts/wages/${id}?month=${month}`}>
      <input type="hidden" name="request" value={randomUUID()} />
      <Select label="النوع" name="kind" defaultValue="advance" options={[["advance", "سلفة"], ["deduction", "خصم"]]} />
      <Field label="المبلغ بالريال" name="amount" inputMode="decimal" />
      <Field label="التاريخ" name="day" type="date" max={now} defaultValue={day} hint="ينقص من راتب شهر هذا التاريخ." />
      <Field label="السبب أو ملاحظة" name="note" maxLength={200} hint="لازم للخصم، واختياري للسلفة." />
    </ActionForm>
  );
}
