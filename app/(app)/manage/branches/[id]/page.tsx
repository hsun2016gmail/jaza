import { saveBranch } from "../../actions";
import { ActiveBox, Field, Select } from "../../_ui/fields";
import { ActionForm } from "../../_ui/form";
import { getBranches, pick } from "../../data";
import { LocationField } from "./location";

export default async function EditBranch({ params }: PageProps<"/manage/branches/[id]">) {
  const branch = pick(await getBranches(), (await params).id);
  const offset = branch.camera_offset_minutes ?? 0;
  return (
    <ActionForm title="تعديل الفرع" action={saveBranch.bind(null, branch.id)} back="/manage/branches">
      <Field label="اسم الفرع" name="name" defaultValue={branch.name} />
      {branch.lat !== undefined && (
        <LocationField value={branch.lat === null ? null : { lat: branch.lat, lng: branch.lng! }} radius={branch.geo_radius!} />
      )}
      {branch.camera_name !== undefined && (
        <fieldset className="flex flex-col gap-3 rounded-xl border border-line p-3">
          <legend className="px-1 font-medium">كاميرا الكاشير</legend>
          <p className="text-sm leading-6 text-muted">
            عشان قائمة المراجعة تعطيك الوقت اللي يظهر على الكاميرا. النظام ما يتصل بها ولا يحفظ تصويراً.
          </p>
          <Field label="اسم الكاميرا في تطبيقها" name="camera" maxLength={60} defaultValue={branch.camera_name} hint="مثل: كاميرا 2. اتركه فاضياً إذا ما عندك." />
          <Select
            label="ساعة الكاميرا"
            name="clock"
            defaultValue={offset > 0 ? "ahead" : offset < 0 ? "behind" : "exact"}
            options={[["exact", "مضبوطة"], ["ahead", "متقدمة"], ["behind", "متأخرة"]]}
          />
          <Field label="الفرق بالدقائق" name="minutes" inputMode="numeric" defaultValue={offset ? Math.abs(offset) : ""} hint="قارنها بساعة جوالك. فاضي إذا مضبوطة." />
        </fieldset>
      )}
      <ActiveBox active={branch.active} hint="إيقاف الفرع يمنع البيع فيه، وتبقى عملياته السابقة." />
    </ActionForm>
  );
}
