import { createAdminClient } from "@/lib/admin";
import { requireOwner } from "@/lib/auth";
import { saveCashier } from "../../actions";
import { ActiveBox, BranchSelect, Field } from "../../_ui/fields";
import { ActionForm } from "../../_ui/form";
import { getBranches, getCashiers, pick, missingPermissions } from "../../data";
import { Permissions } from "../permissions";

export default async function EditCashier({ params }: PageProps<"/manage/cashiers/[id]">) {
  const { id } = await params;
  const [me, cashiers, branches, hidden] = await Promise.all([requireOwner(), getCashiers(), getBranches(), missingPermissions()]);
  const cashier = pick(cashiers, id); // من نفس المنشأة، وبعدها فقط نقرأ بريده بالمفتاح السري
  const account = await createAdminClient()?.auth.admin.getUserById(cashier.id);
  const email = account?.data.user?.email;
  return (
    <ActionForm title="تعديل المستخدم" action={saveCashier.bind(null, cashier.id)} back="/manage/cashiers">
      {email && (
        <p>
          بريد الدخول: <bdi className="font-medium break-all">{email}</bdi>
        </p>
      )}
      <Field label="اسم الموظف" name="name" defaultValue={cashier.name} />
      <BranchSelect branches={branches} value={cashier.branch.id} />
      <Field
        label="كلمة مرور جديدة"
        name="password"
        dir="ltr"
        autoComplete="new-password"
        hint="اتركها فارغة إذا ما تبي تغيّرها."
      />
      {cashier.permissions && <Permissions org={me.org} hidden={hidden} attendance={branches.some((b) => b.lat !== undefined)} value={cashier.permissions} />}
      <ActiveBox active={cashier.active} hint="إيقاف الحساب يمنعه من الدخول والبيع فوراً." />
    </ActionForm>
  );
}
