import type { Reward } from "@/lib/loyalty";
import { Field } from "../../_ui/fields";

export function RewardFields({ reward, example }: { reward?: Reward; example: string }) {
  return (
    <>
      <Field label="اسم المكافأة" name="name" maxLength={60} defaultValue={reward?.name} hint={`مثل: ${example}.`} />
      <Field label="كم نقطة تحتاج؟" name="points" inputMode="numeric" defaultValue={reward?.points} />
      <Field
        label="قيمتها بالريال"
        name="value"
        inputMode="decimal"
        defaultValue={reward ? reward.value / 100 : undefined}
        hint="ينخصم من الفاتورة حتى هذا المبلغ. لو تبغاها مجانية اكتب سعر أغلى شي تعطيه."
      />
    </>
  );
}
