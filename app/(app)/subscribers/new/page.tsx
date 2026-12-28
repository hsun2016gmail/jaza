import { Field } from "../../manage/_ui/fields";
import { ActionForm } from "../../manage/_ui/form";
import { addSubscriber } from "../actions";

export default function NewSubscriber() {
  return (
    <ActionForm title="صالون جديد" action={addSubscriber} back="/subscribers">
      <Field label="اسم الصالون" name="name" />
      <Field label="اسم المالك" name="owner" />
      <Field label="الفرع الأول" name="branch1" />
      <Field label="الفرع الثاني" name="branch2" hint="اختياري. يقدر المالك يضيف فروعاً بعدين." />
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
