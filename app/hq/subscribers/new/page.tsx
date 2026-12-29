import { Field } from "@/app/(app)/manage/_ui/fields";
import { ActionForm } from "@/app/(app)/manage/_ui/form";
import { requireHq } from "@/lib/auth";
import { addSubscriber } from "@/app/hq/actions";

export default async function NewSubscriber() {
  await requireHq("subscribers");
  return (
    <ActionForm title="مشترك جديد" action={addSubscriber} back="/hq/subscribers">
      <Field label="اسم المنشأة" name="name" />
      <Field label="اسم المالك" name="owner" />
      <Field label="بريد المالك" name="email" type="email" dir="ltr" />
      <Field
        label="كلمة المرور"
        name="password"
        dir="ltr"
        autoComplete="new-password"
        hint="8 أحرف أو أكثر. أرسلها للمالك مع البريد ورابط الدخول."
      />
      <Field label="مدة التجربة بالأيام" name="days" inputMode="numeric" dir="ltr" defaultValue="14" />
    </ActionForm>
  );
}
