import { randomUUID } from "node:crypto";
import { today } from "../accounts/data";
import { Field } from "../manage/_ui/fields";

export const PersonFields = ({ name, phone }: { name?: string; phone?: string | null }) => (
  <>
    <Field label="اسم العميل" name="name" maxLength={100} defaultValue={name} />
    <Field label="الجوال (اختياري)" name="phone" type="tel" inputMode="tel" dir="ltr" defaultValue={phone ? `+${phone}` : undefined} hint="عشان ترسل له التذكير بالواتساب." />
  </>
);

/** الكاشير يسجّل لليوم فقط */
export function EntryFields({ owner, due, max }: { owner: boolean; due?: boolean; /** تعبئة الباقي كاملاً */ max?: number }) {
  const day = today();
  return (
    <>
      <input type="hidden" name="request" value={randomUUID()} />
      <Field label="المبلغ بالريال" name="amount" inputMode="decimal" defaultValue={max && max / 100} />
      <Field label="ملاحظة (اختياري)" name="note" maxLength={200} />
      {owner ? <Field label="التاريخ" name="day" type="date" max={day} defaultValue={day} /> : <input type="hidden" name="day" value={day} />}
      {due && <Field label="موعد السداد (اختياري)" name="due" type="date" hint="إذا فات، يظهر لك في JAZA AI." />}
    </>
  );
}
