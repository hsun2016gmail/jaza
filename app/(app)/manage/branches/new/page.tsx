import { saveBranch } from "../../actions";
import { Field } from "../../_ui/fields";
import { ActionForm } from "../../_ui/form";

export default function NewBranch() {
  return (
    <ActionForm title="فرع جديد" action={saveBranch.bind(null, null)} back="/manage/branches">
      <Field label="اسم الفرع" name="name" />
    </ActionForm>
  );
}
