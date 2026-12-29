import type { Metadata } from "next";
import Link from "next/link";
import { wordsOf } from "@/lib/activity";
import { requireMe } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatPrice } from "@/lib/money";
import { PAYMENTS, formatTime, type Sale } from "@/lib/sales";
import { createClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "الإيصالات" };

export default async function ReceiptsPage() {
  const db = await createClient();
  const [me, { data, error }] = await Promise.all([
    requireMe(),
    db
      .from("sales")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50)
      .overrideTypes<Sale[], { merge: false }>(),
  ]);
  if (error) throw new Error(`تعذر قراءة العمليات: ${error.message}`);

  return (
    <>
      <h1 className="text-xl font-bold">آخر العمليات</h1>
      {!can(me, "report") && <p className="mt-1 text-muted">تظهر لك عملياتك أنت اليوم.</p>}
      {data.length === 0 && (
        <p className="mt-4 rounded-2xl border border-line bg-white p-4 text-muted">
          ما فيه عمليات بعد. أول عملية بيع تظهر هنا.
        </p>
      )}
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {data.map((s) => (
          <li key={s.id}>
            <Link
              href={`/receipts/${s.id}`}
              prefetch={false} // القائمة طويلة، وتجهيز كل سطر مسبقاً يثقل الخادم
              className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
            >
              <span className="min-w-0">
                <span className="block font-medium">
                  {wordsOf(me.org).orders && s.order_no ? `طلب ${s.order_no}، ` : ""}إيصال {s.receipt_no}
                  {me.role === "owner" && `، ${s.branch_name}`}
                </span>
                <span className="block text-sm text-muted">
                  {s.barber_name && `${s.barber_name}، `}
                  {PAYMENTS[s.payment]}، {formatTime(s.created_at, me.org.timezone)}
                </span>
              </span>
              <span className="shrink-0 text-end font-bold">
                <span className={s.voided_at ? "line-through" : ""}>{formatPrice(s.total)}</span>
                {s.voided_at && <span className="block text-sm font-medium text-red-700">ملغاة</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
