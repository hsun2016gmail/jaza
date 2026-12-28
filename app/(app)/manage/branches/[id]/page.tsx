import { saveBranch } from "../../actions";
import { ActiveBox, Field } from "../../_ui/fields";
import { ActionForm } from "../../_ui/form";
import { getBranches, pick } from "../../data";

export default async function EditBranch({ params }: PageProps<"/manage/branches/[id]">) {
  const branch = pick(await getBranches(), (await params).id);
  return (
    <ActionForm title="تعديل الفرع" action={saveBranch.bind(null, branch.id)} back="/manage/branches">
      <Field label="اسم الفرع" name="name" defaultValue={branch.name} />
      <ActiveBox active={branch.active} hint="إيقاف الفرع يمنع البيع فيه، وتبقى عملياته السابقة." />
    </ActionForm>
  );
}
