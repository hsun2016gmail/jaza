import { Field } from "@/app/(app)/manage/_ui/fields";
import { HQ_PERMISSIONS, type HqPermission, type Member } from "@/lib/hq";

export function MemberFields({ member, known }: { member?: Member; /** الصلاحيات الجاهزة في قاعدة البيانات */ known: HqPermission[] }) {
  return (
    <>
      <Field label="اسم الموظف" name="name" defaultValue={member?.name} />
      {!member && <Field label="البريد" name="email" type="email" dir="ltr" />}
      <Field
        label={member ? "كلمة مرور جديدة" : "كلمة المرور"}
        name="password"
        dir="ltr"
        autoComplete="new-password"
        hint={member ? "اتركها فاضية إذا ما تبغى تغيّرها." : "8 أحرف أو أكثر. أرسلها له مع البريد ورابط الدخول."}
      />
      <fieldset className="rounded-xl border border-line p-3">
        <legend className="px-1 font-medium">الصلاحيات</legend>
        {(Object.keys(HQ_PERMISSIONS) as HqPermission[]).filter((p) => known.includes(p)).map((p) => (
          <label key={p} className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name={`can_${p}`} defaultChecked={member?.permissions.includes(p)} className="size-5 shrink-0 accent-action" />
            {HQ_PERMISSIONS[p]}
          </label>
        ))}
        <p className="mt-1 text-sm text-muted">يشوف قائمة المشتركين دائماً. الدخل للاشتراكات فقط، والفريق والسجل وكلمات المرور لك أنت فقط.</p>
      </fieldset>
    </>
  );
}
