import { saveBarber } from "../../actions";
import { BranchSelect, Field } from "../../_ui/fields";
import { ActionForm } from "../../_ui/form";
import { getBranches } from "../../data";

export default async function NewBarber() {
  return (
    <ActionForm title="حلاق جديد" action={saveBarber.bind(null, null)} back="/manage/barbers">
      <Field label="اسم الحلاق" name="name" />
      <BranchSelect branches={await getBranches()} />
    </ActionForm>
  );
}
