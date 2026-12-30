import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { READY_TEXT, type PagerNumbers } from "@/lib/pager";
import { createClient } from "@/lib/supabase";
import { NotReady } from "../../accounts/_ui/parts";
import { Field } from "../../manage/_ui/fields";
import { ActionForm } from "../../manage/_ui/form";
import { savePager } from "../actions";

export const metadata: Metadata = { title: "بيجر العملاء" };

export default async function PagerPage() {
  const [me, stats] = await Promise.all([requireOwner(), createClient().then((db) => db.rpc("pager_stats"))]);
  if (me.org.pager_on === undefined) return <NotReady />;
  const n = stats.data as PagerNumbers | null;
  return (
    <div className="mx-auto grid max-w-md grid-cols-[minmax(0,1fr)] gap-4">
      <Link href="/prep" className="inline-grid min-h-11 w-fit place-items-center font-medium text-action">
        شاشة التحضير
      </Link>
      <div>
        <ActionForm title="بيجر العملاء" action={savePager} back="/prep">
          <p className="leading-7 text-muted">
            العميل يصوّر رمزاً من شاشة الإيصال ويتابع طلبه من جواله. لما يضغط الموظف «جاهز» يوصله التنبيه، بدون جهاز ولا تطبيق.
          </p>
          <label className="flex min-h-11 items-start gap-3 font-medium">
            <input type="checkbox" name="on" defaultChecked={me.org.pager_on} className="mt-1 size-5 accent-action" />
            <span>
              تفعيل البيجر
              <span className="block text-sm font-normal text-muted">يشغّل شاشة التحضير معه، لأن «جاهز» ينضغط منها.</span>
            </span>
          </label>
          <Field label="رسالة الجاهزية (اختياري)" name="message" maxLength={100} defaultValue={me.org.pager_message} placeholder={READY_TEXT} hint="تظهر للعميل تحت «طلبك جاهز»." />
        </ActionForm>
      </div>
      {!!n?.orders && (
        <section aria-labelledby="numbers" className="rounded-2xl border border-line bg-white p-4">
          <h2 id="numbers" className="font-bold">
            آخر 30 يوماً
          </h2>
          <dl className="mt-3 grid grid-cols-2 gap-3">
            {(
              [
                ["طلبات لها بيجر", n.orders],
                ["فتحها العميل", n.opened],
                ["انرسل لها إشعار", n.sent],
                ["ما انرسل إشعارها", n.failed],
              ] as const
            ).map(([name, value]) => (
              <div key={name}>
                <dt className="text-sm text-muted">{name}</dt>
                <dd className="text-2xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <section aria-labelledby="iphone" className="rounded-2xl border border-line bg-white p-4 leading-7">
        <h2 id="iphone" className="font-bold">
          وش يوصل العميل؟
        </h2>
        <ul className="mt-2 list-disc ps-5">
          <li>أندرويد: يهتز ويرن لين يوقفه العميل، ويوصله إشعار حتى لو قفل الصفحة.</li>
          <li>آيفون: يرن وقرص البيجر يهتز على الشاشة، والصفحة لازم تبقى مفتوحة. Apple ما تسمح للمواقع تهز الجوال نفسه.</li>
          <li>الجوال الصامت ما يطلع منه صوت.</li>
        </ul>
        <p className="mt-2 text-muted">إذا ما فعّل العميل الإشعارات، يطلع لك تنبيه في شاشة التحضير تناديه برقمه.</p>
      </section>
    </div>
  );
}
