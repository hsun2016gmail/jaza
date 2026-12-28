import { saveBarber } from "../../actions";
import { ActiveBox, BranchSelect, Field } from "../../_ui/fields";
import { ActionForm } from "../../_ui/form";
import { getBarbers, getBranches, pick } from "../../data";

export default async function EditBarber({ params }: PageProps<"/manage/barbers/[id]">) {
  const { id } = await params;
  const [barbers, branches] = await Promise.all([getBarbers(), getBranches()]);
  const barber = pick(barbers, id);
  return (
    <ActionForm title="تعديل الحلاق" action={saveBarber.bind(null, barber.id)} back="/manage/barbers">
      <Field label="اسم الحلاق" name="name" defaultValue={barber.name} />
      <BranchSelect branches={branches} value={barber.branch.id} />
      <ActiveBox active={barber.active} hint="الحلاق الموقوف ما يظهر في شاشة البيع، وتبقى مبيعاته السابقة." />
    </ActionForm>
  );
}
