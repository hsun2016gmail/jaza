import { saveBarber } from "../../actions";
import { ActiveBox, BranchSelect, Field, SellsBox } from "../../_ui/fields";
import { ActionForm } from "../../_ui/form";
import { getBarbers, getBranches, pick } from "../../data";

export default async function EditBarber({ params }: PageProps<"/manage/barbers/[id]">) {
  const { id } = await params;
  const [barbers, branches] = await Promise.all([getBarbers(), getBranches()]);
  const barber = pick(barbers, id);
  return (
    <ActionForm title="تعديل العامل" action={saveBarber.bind(null, barber.id)} back="/manage/barbers">
      <Field label="اسم العامل" name="name" defaultValue={barber.name} />
      <BranchSelect branches={branches} value={barber.branch.id} />
      <SellsBox sells={barber.sells !== false} />
      <ActiveBox active={barber.active} hint="العامل الموقوف ما يظهر في شاشة البيع ولا ينحسب له راتب جديد، وتبقى مبيعاته السابقة." />
    </ActionForm>
  );
}
