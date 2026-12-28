import { addCashier } from "../../actions";
import { BranchSelect, Field } from "../../_ui/fields";
import { ActionForm } from "../../_ui/form";
import { getBranches } from "../../data";

export default async function NewCashier() {
  return (
    <ActionForm title="كاشير جديد" action={addCashier} back="/manage/cashiers">
      <Field label="اسم الكاشير" name="name" />
      <BranchSelect branches={await getBranches()} />
      <Field label="البريد" name="email" type="email" dir="ltr" />
      <Field
        label="كلمة المرور"
        name="password"
        dir="ltr"
        autoComplete="new-password"
        hint="8 أحرف أو أكثر. أعطها للكاشير مع البريد."
      />
    </ActionForm>
  );
}
