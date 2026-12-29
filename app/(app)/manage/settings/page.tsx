import type { Metadata } from "next";
import { ACTIVITY_OPTIONS } from "@/lib/activity";
import { requireOwner } from "@/lib/auth";
import { NotReady } from "../../accounts/_ui/parts";
import { saveSettings } from "../actions";
import { Field, Select } from "../_ui/fields";
import { ActionForm } from "../_ui/form";

export const metadata: Metadata = { title: "إعدادات المنشأة" };

export default async function SettingsPage() {
  const { org } = await requireOwner();
  if (org.activity === undefined) return <NotReady />;
  return (
    <ActionForm title="إعدادات المنشأة" action={saveSettings} back="/manage/services">
      <Field label="اسم المنشأة" name="name" defaultValue={org.name} hint="يظهر في الإيصال." />
      <Select label="النشاط" name="activity" defaultValue={org.activity} options={ACTIVITY_OPTIONS} hint="تتغير به الكلمات في الشاشات. مبيعاتك وأرقامك ما تتغير." />
      <Field
        label="أقصى خصم للكاشير %"
        name="discount"
        inputMode="numeric"
        defaultValue={org.cashier_max_discount}
        hint="صفر يعني الكاشير ما يقدر يخصم. المالك يخصم بدون حد."
      />
      <label className="flex min-h-11 items-start gap-3 font-medium">
        <input type="checkbox" name="without" defaultChecked={org.sell_without_worker} className="mt-1 size-5 accent-action" />
        <span>
          السماح بالبيع بدون تحديد الموظف
          <span className="block text-sm font-normal text-muted">العملية اللي بدون موظف ما تدخل في نسبة أحد.</span>
        </span>
      </label>
    </ActionForm>
  );
}
