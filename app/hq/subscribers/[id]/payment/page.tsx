import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { startOf } from "@/lib/hq";
import { Field } from "@/app/(app)/manage/_ui/fields";
import { ActionForm } from "@/app/(app)/manage/_ui/form";
import { addPayment } from "@/app/hq/actions";
import { requireHq } from "@/lib/auth";
import { getHq } from "@/app/hq/data";
import { PlanAndMonths } from "./plan";

export default async function NewPayment({ params }: PageProps<"/hq/subscribers/[id]/payment">) {
  await requireHq("billing");
  const [{ id }, { ready, subscribers }] = await Promise.all([params, getHq()]);
  const s = subscribers.find((x) => x.id === id);
  if (!s || !ready) notFound();
  return (
    <ActionForm title={`دفعة من ${s.name}`} action={addPayment.bind(null, s.id)} back={`/hq/subscribers/${s.id}`}>
      <input type="hidden" name="request" defaultValue={randomUUID()} />
      <PlanAndMonths plan={s.plan} branches={s.branches} hint={`تنضاف بعد ${startOf(s).replaceAll("-", "/")}، والبيع يشتغل عنده مباشرة.`} />
      <Field label="المبلغ بالريال" name="amount" inputMode="decimal" />
      <Field label="تاريخ الدفع" name="paid_on" type="date" defaultValue={s.today} />
      <Field label="ملاحظة (اختياري)" name="note" maxLength={200} placeholder="مثل: تحويل الراجحي" />
    </ActionForm>
  );
}
