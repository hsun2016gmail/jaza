import { Field, Select } from "@/app/(app)/manage/_ui/fields";
import type { Marketer } from "@/lib/hq";

export function MarketerFields({ marketer: m }: { marketer?: Marketer }) {
  return (
    <>
      <Field label="اسم المسوّق" name="name" defaultValue={m?.name} />
      <Field label="جواله" name="phone" type="tel" dir="ltr" defaultValue={m?.phone ? `+${m.phone}` : ""} placeholder="05xxxxxxxx" />
      <Field label="الكود" name="code" dir="ltr" defaultValue={m?.code} hint="حروف إنجليزية وأرقام، مثل ahmed10. يظهر في رابطه. لو غيّرته يوقف الرابط القديم." />
      <Field label="نسبة العمولة %" name="percent" inputMode="numeric" defaultValue={m?.percent} hint="تغييرها يسري على الدفعات الجاية فقط." />
      <Select
        label="العمولة على"
        name="every"
        defaultValue={m?.every_payment ? "1" : ""}
        options={[["", "أول دفعة من كل مشترك"], ["1", "كل دفعة يدفعها المشترك"]]}
      />
    </>
  );
}
