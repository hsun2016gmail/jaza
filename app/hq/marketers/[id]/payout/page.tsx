import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { today } from "@/app/(app)/accounts/data";
import { Field } from "@/app/(app)/manage/_ui/fields";
import { ActionForm } from "@/app/(app)/manage/_ui/form";
import { requireHq } from "@/lib/auth";
import { formatPrice } from "@/lib/money";
import { addPayout } from "../../../actions";
import { getMarketing } from "../../data";

export default async function NewPayout({ params }: PageProps<"/hq/marketers/[id]/payout">) {
  await requireHq("billing");
  const [{ id }, data] = await Promise.all([params, getMarketing()]);
  const m = data?.marketers.find((x) => x.id === id);
  if (!m) notFound();
  const due = Math.max(m.earned - m.paid, 0);
  return (
    <ActionForm title={`دفع عمولة ${m.name}`} action={addPayout.bind(null, m.id)} back={`/hq/marketers/${m.id}`}>
      <input type="hidden" name="request" defaultValue={randomUUID()} />
      <p className="text-muted">تسجيل فقط بعد ما تحوّل له. النظام ما يحوّل فلوس.</p>
      <Field label="المبلغ بالريال" name="amount" inputMode="decimal" defaultValue={due / 100} hint={`المستحق له ${formatPrice(due)}`} />
      <Field label="تاريخ الدفع" name="paid_on" type="date" defaultValue={today()} />
      <Field label="ملاحظة (اختياري)" name="note" maxLength={200} />
    </ActionForm>
  );
}
