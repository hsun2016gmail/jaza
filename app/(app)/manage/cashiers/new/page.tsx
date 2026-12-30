import { requireOwner } from "@/lib/auth";
import { JOBS } from "@/lib/permissions";
import { addCashier } from "../../actions";
import { BranchSelect, Field } from "../../_ui/fields";
import { ActionForm } from "../../_ui/form";
import { getBranches, missingPermissions } from "../../data";
import { Permissions } from "../permissions";

export default async function NewCashier() {
  const [me, branches, hidden] = await Promise.all([requireOwner(), getBranches(), missingPermissions()]);
  return (
    <ActionForm title="مستخدم جديد" action={addCashier} back="/manage/cashiers">
      <Field label="اسم الموظف" name="name" />
      <BranchSelect branches={branches} />
      <Field label="البريد" name="email" type="email" dir="ltr" />
      <Field
        label="كلمة المرور"
        name="password"
        dir="ltr"
        autoComplete="new-password"
        hint="8 أحرف أو أكثر. أعطها للموظف مع البريد."
      />
      {me.permissions && <Permissions org={me.org} hidden={hidden} attendance={branches.some((b) => b.lat !== undefined)} value={JOBS[0].permissions} />}
    </ActionForm>
  );
}
