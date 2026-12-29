import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { NotReady } from "../../accounts/_ui/parts";
import { saveShop } from "../actions";
import { Field } from "../_ui/fields";
import { ImageInput } from "../_ui/image-input";
import { ActionForm } from "../_ui/form";

export const metadata: Metadata = { title: "الشعار وبيانات المحل" };

export default async function ShopPage({ searchParams }: PageProps<"/manage/shop">) {
  const [{ org }, { saved }] = await Promise.all([requireOwner(), searchParams]);
  if (org.logo_id === undefined) return <NotReady />;
  return (
    <>
      {saved && (
        <p role="status" className="mx-auto mb-3 max-w-md rounded-xl bg-green-800 p-3 text-center font-bold text-white">
          انحفظت بيانات المحل
        </p>
      )}
      <ActionForm title="الشعار وبيانات المحل" action={saveShop} back="/manage/services">
        <p className="leading-7 text-muted">تظهر على كل إيصال. اترك أي خانة فارغة إذا ما تبغاها تظهر.</p>
        <ImageInput key={org.logo_id} name="logo" what="الشعار" current={org.logo_id ? `/logo/${org.logo_id}` : null} />
        <Field label="رقم السجل التجاري" name="cr" inputMode="numeric" dir="ltr" defaultValue={org.cr_number} hint="10 أرقام." />
        <Field label="رقم التواصل" name="phone" type="tel" dir="ltr" defaultValue={org.contact_phone} />
        <Field label="رقم ثاني" name="phone2" type="tel" dir="ltr" defaultValue={org.contact_phone2} />
        <Field label="العنوان" name="address" maxLength={200} defaultValue={org.address} />
        <Field label="عبارة آخر الإيصال" name="note" maxLength={200} defaultValue={org.receipt_note} hint="مثل: شكراً لزيارتكم، أو حساباتكم في التواصل." />
      </ActionForm>
    </>
  );
}
