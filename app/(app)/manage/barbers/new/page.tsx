import { saveBarber } from "../../actions";
import { BranchSelect, Field, SellsBox } from "../../_ui/fields";
import { ActionForm } from "../../_ui/form";
import { getBranches } from "../../data";

export default async function NewBarber() {
  return (
    <ActionForm title="عامل جديد" action={saveBarber.bind(null, null)} back="/manage/barbers">
      <Field label="اسم العامل" name="name" />
      <BranchSelect branches={await getBranches()} />
      <SellsBox sells />
    </ActionForm>
  );
}
