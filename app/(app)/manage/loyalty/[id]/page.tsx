import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { pointsText, type Card } from "@/lib/loyalty";
import { formatPrice } from "@/lib/money";
import { formatTime } from "@/lib/sales";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import { NotReady } from "../../../accounts/_ui/parts";
import { notReady } from "../../../accounts/data";
import { Stamps } from "../../../stamps";
import { Field, Select } from "../../_ui/fields";
import { ActionForm } from "../../_ui/form";
import { adjustPoints } from "../actions";

export const metadata: Metadata = { title: "سجل العميل" };

type Move = {
  at: string;
  sale_id: string | null;
  receipt_no: number | null;
  branch: string | null;
  who: string;
  total: number | null;
  /** null = عملية بنظام الأختام */
  earned: number | null;
  used: number;
  stamps_used: number;
  reward: string;
  voided: boolean;
  reason: string;
};

export default async function CustomerPage({ params, searchParams }: PageProps<"/manage/loyalty/[id]">) {
  const [{ id }, { saved }, me] = await Promise.all([params, searchParams, requireOwner()]);
  if (!UUID.test(id)) notFound();
  const { data, error } = await (await createClient()).rpc("customer_history", { p_id: id });
  if (notReady(error)) return <NotReady />;
  if (error) throw new Error(`تعذر قراءة سجل العميل: ${error.message}`);
  if (!data) notFound();
  const c = data as Card & { expired: number; history: Move[] };
  const day = (d: string) => d.replaceAll("-", "/");
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="grid min-w-0 gap-4">
        {saved && (
          <p role="status" className="rounded-xl bg-green-800 p-3 text-center font-bold text-white">
            انحفظ تعديل الرصيد
          </p>
        )}
        <section aria-labelledby="who" className="rounded-2xl border border-line bg-white p-4">
          <h1 id="who" className="text-xl font-bold break-words">
            {c.name || "بدون اسم"}
          </h1>
          <bdi dir="ltr" className="text-muted">
            +{c.phone}
          </bdi>
          {c.points !== undefined ? (
            <>
              <p className="mt-3 text-3xl font-bold">{pointsText(c.points)}</p>
              {c.expires && <p className="text-muted">{`${pointsText(c.expiring!)} صالحة حتى ${day(c.expires)}`}</p>}
              {c.expired > 0 && <p className="text-muted">انتهت من قبل: {pointsText(c.expired)}</p>}
            </>
          ) : (
            c.every > 0 && (
              <div className="mt-3">
                <Stamps stamps={c.stamps} every={c.every} />
              </div>
            )
          )}
          <Link href="/manage/loyalty" className="mt-2 inline-grid min-h-11 place-items-center font-medium text-action">
            كل العملاء
          </Link>
        </section>
        {c.points !== undefined && (
          <div>
          <ActionForm key={c.history[0]?.at} title="تعديل الرصيد" action={adjustPoints.bind(null, id)} back="/manage/loyalty">
            <input type="hidden" name="request" defaultValue={randomUUID()} />
            <Select label="العملية" name="way" defaultValue="plus" options={[["plus", "إضافة نقاط"], ["minus", "خصم نقاط"]]} />
            <Field label="عدد النقاط" name="points" inputMode="numeric" />
            <Field label="السبب" name="reason" maxLength={200} hint="ينحفظ في السجل باسمك، وما ينحذف." />
          </ActionForm>
          </div>
        )}
      </div>
      <section aria-labelledby="history" className="min-w-0">
        <h2 id="history" className="text-xl font-bold">
          السجل
        </h2>
        {c.history.length === 0 && <p className="mt-3 text-muted">ما فيه حركات بعد.</p>}
        <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white px-4">
          {c.history.map((m) => (
            <li key={`${m.at}${m.sale_id}`} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                {m.sale_id ? (
                  <Link href={`/receipts/${m.sale_id}`} prefetch={false} className="font-medium text-action">
                    إيصال {m.receipt_no}، {formatPrice(m.total!)}
                  </Link>
                ) : (
                  <p className="font-medium break-words">{m.reason}</p>
                )}
                {m.reward && <p className="break-words">استبدل: {m.reward}</p>}
                <p className="text-sm break-words text-muted">
                  {[formatTime(m.at, me.org.timezone), m.branch, m.who].filter(Boolean).join("، ")}
                </p>
              </div>
              <p className="shrink-0 text-end font-bold">
                {m.voided ? (
                  <span className="text-sm text-red-700">ملغاة، ما تنحسب</span>
                ) : m.earned === null ? (
                  <span>{m.stamps_used ? `−${m.stamps_used} ختم` : "+1 ختم"}</span>
                ) : (
                  <>
                    {(m.earned > 0 || !m.used) && <span className="block text-green-800">+{m.earned}</span>}
                    {m.used > 0 && <span className="block text-red-700">−{m.used}</span>}
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
