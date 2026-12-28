import { notFound } from "next/navigation";
import { whatsappLink } from "@/lib/whatsapp";
import { ActiveBox, Field } from "../../manage/_ui/fields";
import { ActionForm } from "../../manage/_ui/form";
import { saveSubscriber } from "../actions";
import { getSubscribers } from "../data";

export default async function EditSubscriber({ params }: PageProps<"/subscribers/[id]">) {
  const { id } = await params;
  const s = (await getSubscribers()).find((x) => x.id === id);
  if (!s) notFound();
  return (
    <ActionForm title={s.name} action={saveSubscriber.bind(null, s.id)} back="/subscribers">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted">المالك</dt>
        <dd className="break-words">{s.owner_name}</dd>
        <dt className="text-muted">البريد</dt>
        <dd className="break-all">{s.owner_email}</dd>
        {s.phone && (
          <>
            <dt className="text-muted">الجوال</dt>
            <dd>
              <a
                href={whatsappLink(`السلام عليكم ${s.owner_name}، معك كاشير جازة`, s.phone)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-action underline"
              >
                <bdi dir="ltr">+{s.phone}</bdi>
              </a>
            </dd>
          </>
        )}
        <dt className="text-muted">تاريخ الإضافة</dt>
        <dd>{s.created_at.slice(0, 10).replaceAll("-", "/")}</dd>
      </dl>
      <Field
        label="آخر يوم في التجربة"
        name="last_day"
        type="date"
        defaultValue={s.trial_last_day ?? ""}
        hint="غيّر التاريخ للتمديد. امسحه لو اشترك وتبغاه بدون مدة."
      />
      {s.owner_id && (
        <Field
          label="كلمة مرور جديدة للمالك"
          name="password"
          dir="ltr"
          autoComplete="new-password"
          hint="لو نسي كلمته. اتركها فاضية إذا ما تبغى تغيّرها."
        />
      )}
      <ActiveBox active={!s.suspended} hint="إيقافه يوقف البيع فقط. تقاريره وإيصالاته تبقى متاحة له." />
    </ActionForm>
  );
}
