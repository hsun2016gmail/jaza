import Link from "next/link";
import { notFound } from "next/navigation";
import { ActiveBox } from "@/app/(app)/manage/_ui/fields";
import { ActionForm } from "@/app/(app)/manage/_ui/form";
import { requireHq } from "@/lib/auth";
import { formatPrice } from "@/lib/money";
import { origin } from "@/lib/origin";
import { whatsappLink } from "@/lib/whatsapp";
import { saveMarketer, voidPayout } from "../../actions";
import { getMarketing } from "../data";
import { MarketerFields } from "../fields";

export default async function EditMarketer({ params }: PageProps<"/hq/marketers/[id]">) {
  const [{ id }, me, data, site] = await Promise.all([params, requireHq("marketing"), getMarketing(), origin()]);
  const m = data?.marketers.find((x) => x.id === id);
  if (!m) notFound();
  const billing = me.permissions.includes("billing");
  const payouts = data!.payouts.filter((p) => p.marketer_id === m.id);
  const [link, page] = [`${site}/?ref=${m.code}`, `${site}/p/${m.token}`];
  const card = "mx-auto mb-4 max-w-md rounded-2xl border border-line bg-white p-4";
  return (
    <>
      <section aria-labelledby="numbers" className={card}>
        <h2 id="numbers" className="font-bold">
          أرقامه
        </h2>
        <dl className="mt-2 grid grid-cols-2 gap-3">
          {[
            ["سجّلوا برابطه", m.joined],
            ["اشتركوا ودفعوا", m.paying],
            ["عمولته كلها", formatPrice(m.earned)],
            ["دفعنا له", formatPrice(m.paid)],
          ].map(([name, value]) => (
            <div key={name}>
              <dt className="text-sm text-muted">{name}</dt>
              <dd className="text-xl font-bold">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-lg font-bold">
          {m.earned >= m.paid ? `المستحق له: ${formatPrice(m.earned - m.paid)}` : `مدفوع له زيادة: ${formatPrice(m.paid - m.earned)}`}
        </p>
        <p className="mt-3 text-sm text-muted">رابط التسجيل</p>
        <p dir="ltr" className="break-all">
          {link}
        </p>
        <p className="mt-2 text-sm text-muted">صفحته الخاصة، يشوف فيها أرقامه بدون دخول</p>
        <a href={`/p/${m.token}`} target="_blank" dir="ltr" className="block break-all text-action underline">
          {page}
        </a>
        <a
          href={whatsappLink(`السلام عليكم ${m.name}، هذا رابطك للتسويق لكاشير جازة:\n${link}\n\nوهنا تتابع أرقامك وعمولتك (خاص فيك، لا ترسله لأحد):\n${page}`, m.phone ?? "")}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 grid min-h-12 place-items-center rounded-xl border border-line font-bold text-action"
        >
          أرسل له الروابط بالواتساب
        </a>
      </section>
      {(billing || payouts.length > 0) && (
        <section aria-labelledby="payouts" className={card}>
          <div className="flex items-center justify-between gap-3">
            <h2 id="payouts" className="font-bold">
              المدفوع له
            </h2>
            {billing && m.earned > m.paid && (
              <Link href={`/hq/marketers/${m.id}/payout`} className="grid min-h-11 place-items-center rounded-xl bg-action px-4 font-bold text-white">
                سجّل دفع
              </Link>
            )}
          </div>
          {payouts.length === 0 && <p className="mt-2 text-muted">ما دفعت له شي بعد.</p>}
          <ul className="mt-2 divide-y divide-line">
            {payouts.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className={`block font-bold ${p.voided ? "text-muted line-through" : ""}`}>{formatPrice(p.amount)}</span>
                  <span className="block text-sm break-words text-muted">
                    {p.paid_on.replaceAll("-", "/")}
                    {p.note && `، ${p.note}`}
                  </span>
                </span>
                {p.voided ? (
                  <span className="shrink-0 text-sm font-medium text-red-700">ملغاة</span>
                ) : (
                  billing && (
                    <details className="shrink-0 text-end">
                      <summary className="grid min-h-11 cursor-pointer place-items-center px-2 text-sm font-medium text-red-700">إلغاء</summary>
                      <form action={voidPayout.bind(null, m.id, p.id)}>
                        <button className="min-h-11 rounded-xl border border-red-700 px-3 text-sm font-bold text-red-700">أكّد الإلغاء</button>
                      </form>
                    </details>
                  )
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <ActionForm title={m.name} action={saveMarketer.bind(null, m.id)} back="/hq/marketers">
        <MarketerFields marketer={m} />
        <ActiveBox active={m.active} hint="إيقافه يوقف الكود للمسجلين الجدد. عمولته على من جابهم قبل تستمر." />
      </ActionForm>
    </>
  );
}
