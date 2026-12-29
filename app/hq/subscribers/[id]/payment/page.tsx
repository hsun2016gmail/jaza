import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { startOf } from "@/lib/hq";
import { Field, Select } from "@/app/(app)/manage/_ui/fields";
import { ActionForm } from "@/app/(app)/manage/_ui/form";
import { addPayment } from "@/app/hq/actions";
import { requireHq } from "@/lib/auth";
import { getHq } from "@/app/hq/data";

export default async function NewPayment({ params }: PageProps<"/hq/subscribers/[id]/payment">) {
  await requireHq("billing");
  const [{ id }, { ready, subscribers }] = await Promise.all([params, getHq()]);
  const s = subscribers.find((x) => x.id === id);
  if (!s || !ready) notFound();
  return (
    <ActionForm title={`دفعة من ${s.name}`} action={addPayment.bind(null, s.id)} back={`/hq/subscribers/${s.id}`}>
      <input type="hidden" name="request" defaultValue={randomUUID()} />
      <Field label="المبلغ بالريال" name="amount" inputMode="decimal" />
      <Select
        label="مدة الاشتراك"
        name="months"
        defaultValue="1"
        options={[["1", "شهر"], ["3", "3 شهور"], ["6", "6 شهور"], ["12", "سنة"]]}
        hint={`تنضاف بعد ${startOf(s).replaceAll("-", "/")}، والبيع يشتغل عنده مباشرة.`}
      />
      <Field label="تاريخ الدفع" name="paid_on" type="date" defaultValue={s.today} />
      <Field label="ملاحظة (اختياري)" name="note" maxLength={200} placeholder="مثل: تحويل الراجحي" />
    </ActionForm>
  );
}
