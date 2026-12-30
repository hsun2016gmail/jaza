import Link from "next/link";
import { notFound } from "next/navigation";
import { ACTIVITIES, isActivity } from "@/lib/activity";
import { requireHq } from "@/lib/auth";
import { formatPrice } from "@/lib/money";
import { PLANS } from "@/lib/plans";
import { statusText } from "@/lib/hq";
import { whatsappLink } from "@/lib/whatsapp";
import { ActiveBox, Field, Select, TextArea } from "@/app/(app)/manage/_ui/fields";
import { ActionForm } from "@/app/(app)/manage/_ui/form";
import { saveSubscriber, voidPayment } from "@/app/hq/actions";
import { getHq } from "@/app/hq/data";
import { getMarketing } from "@/app/hq/marketers/data";

export default async function EditSubscriber({ params }: PageProps<"/hq/subscribers/[id]">) {
  const { id } = await params;
  const { ready, subscribers, payments, tickets } = await getHq();
  const me = await requireHq();
  const [billing, info] = [me.permissions.includes("billing"), me.permissions.includes("subscribers")];
  const s = subscribers.find((x) => x.id === id);
  const marketing = me.permissions.includes("marketing") ? await getMarketing() : null;
  if (!s) notFound();
  const paid = payments.filter((p) => p.org_id === s.id);
  const day = (d: string) => d.slice(0, 10).replaceAll("-", "/");
  return (
    <>
    <ActionForm title={s.name} action={saveSubscriber.bind(null, s.id)} back="/hq/subscribers">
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
        <dd>{day(s.created_at)}</dd>
        {ready && (
          <>
            <dt className="text-muted">الحالة</dt>
            <dd>{statusText(s)}</dd>
            {s.plan && (
              <>
                <dt className="text-muted">الباقة</dt>
                <dd>{PLANS[s.plan].name}</dd>
              </>
            )}
            <dt className="text-muted">النشاط</dt>
            <dd>{isActivity(s.activity) ? ACTIVITIES[s.activity].name : "أخرى"}</dd>
            <dt className="text-muted">آخر بيع</dt>
            <dd>{s.last_sale ? day(s.last_sale) : "ما سجّل بعد"}</dd>
            <dt className="text-muted">العمليات</dt>
            <dd>
              {s.sales_7} آخر 7 أيام، {s.sales_30} آخر 30 يوماً
            </dd>
            <dt className="text-muted">الفروع والموظفون</dt>
            <dd>
              {s.branches}، {s.staff}
            </dd>
            {me.permissions.includes("support") && (
              <>
                <dt className="text-muted">مشاكل مفتوحة</dt>
                <dd>{tickets.filter((t) => t.org_id === s.id && !t.closed).length}</dd>
              </>
            )}
          </>
        )}
      </dl>
      {billing && <>
      <input type="hidden" name="billing" value="1" />
      <Field
        label={s.subscribed ? "آخر يوم في الاشتراك" : "آخر يوم في التجربة"}
        name="last_day"
        type="date"
        defaultValue={s.trial_last_day ?? ""}
        hint="غيّر التاريخ للتمديد. امسحه لو تبغاه بدون مدة."
      />
      {s.plan && (
        <Select
          label="الباقة"
          name="plan"
          defaultValue={s.plan}
          options={Object.entries(PLANS).map(([id, p]) => [id, p.name] as const)}
          hint="التجربة على باقة الأعمال. النزول إلى الأساسية يوقف عنده التحضير والبيجر والولاء والمخزون، وبياناتها تبقى."
        />
      )}
      </>}
      {me.owner && s.owner_id && (
        <Field
          label="كلمة مرور جديدة للمالك"
          name="password"
          dir="ltr"
          autoComplete="new-password"
          hint="لو نسي كلمته. اتركها فاضية إذا ما تبغى تغيّرها."
        />
      )}
      {ready && info && (
        <>
          <Field label="جوال التواصل" name="phone" type="tel" dir="ltr" defaultValue={s.phone ? `+${s.phone}` : ""} />
          <TextArea label="ملاحظات خاصة لك" name="note" maxLength={1000} rows={3} defaultValue={s.note} hint="ما يشوفها المشترك." />
        </>
      )}
      {marketing && marketing.marketers.length > 0 && (
        <Select
          label="جاء عن طريق"
          name="marketer"
          defaultValue={marketing.referrals.find((r) => r.org_id === s.id)?.marketer_id ?? ""}
          options={[["", "بدون مسوّق"], ...marketing.marketers.map((m) => [m.id, m.name] as const)]}
          hint="تغييره يسري على الدفعات الجاية فقط."
        />
      )}
      {billing && <ActiveBox active={!s.suspended} hint="إيقافه يوقف البيع فقط. تقاريره وإيصالاته تبقى متاحة له." />}
    </ActionForm>
    {ready && billing && (
      <section aria-labelledby="payments" className="mx-auto mt-4 max-w-md rounded-2xl border border-line bg-white p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="payments" className="font-bold">
            دفعات الاشتراك
          </h2>
          <Link href={`/hq/subscribers/${s.id}/payment`} className="grid min-h-11 place-items-center rounded-xl bg-action px-4 font-bold text-white">
            سجّل دفعة
          </Link>
        </div>
        {paid.length === 0 && <p className="mt-2 text-muted">ما فيه دفعات مسجلة.</p>}
        <ul className="mt-2 divide-y divide-line">
          {paid.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className={`block font-bold ${p.voided ? "text-muted line-through" : ""}`}>{formatPrice(p.amount)}</span>
                <span className="block text-sm break-words text-muted">
                  دفع {day(p.paid_on)}، حتى {day(p.until)}
                  {p.note && `، ${p.note}`}
                </span>
              </span>
              {p.voided ? (
                <span className="shrink-0 text-sm font-medium text-red-700">ملغاة</span>
              ) : (
                <details className="shrink-0 text-end">
                  <summary className="grid min-h-11 cursor-pointer place-items-center px-2 text-sm font-medium text-red-700">إلغاء</summary>
                  <form action={voidPayment.bind(null, s.id, p.id)}>
                    <button className="min-h-11 rounded-xl border border-red-700 px-3 text-sm font-bold text-red-700">أكّد الإلغاء</button>
                  </form>
                </details>
              )}
            </li>
          ))}
        </ul>
        {paid.some((p) => p.voided) && <p className="text-sm text-muted">إلغاء الدفعة يشيلها من الدخل فقط. عدّل آخر يوم فوق إذا يلزم.</p>}
      </section>
    )}
    </>
  );
}
