import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { wordsOf } from "@/lib/activity";
import { requireMe } from "@/lib/auth";
import { businessDay } from "@/lib/day";
import { cardText, type Card } from "@/lib/loyalty";
import { can } from "@/lib/permissions";
import { formatPrice } from "@/lib/money";
import { PAYMENTS, formatTime, type Sale } from "@/lib/sales";
import { createClient } from "@/lib/supabase";
import { CameraTime, type Camera } from "../../report/camera";
import { PrintButton } from "./print-button";
import { SendReceipt } from "./send";
import { VoidForm } from "./void-form";

export const metadata: Metadata = { title: "إيصال" };

type Receipt = Sale & { branch: Camera | null; items: { service_name: string; price: number; qty: number; options?: string; line?: number }[] };

export default async function ReceiptPage({ params, searchParams }: PageProps<"/receipts/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const [me, { data, error }, customer] = await Promise.all([
    requireMe(),
    db.from("sales").select("*, items:sale_items(*), branch:branches(*)").eq("id", id).maybeSingle(),
    db.rpc("sale_customer", { p_sale_id: id }).then((r) => (r.error ? null : (r.data as Card | null))), // ما فيه ولاء قبل ملفه
  ]);
  if (error) throw new Error(`تعذر قراءة الإيصال: ${error.message}`);
  if (!data) notFound(); // غير موجود، أو من فرع ما يحق للمستخدم يشوفه
  const sale = data as Receipt;
  const time = formatTime(sale.created_at, me.org.timezone);

  const items = sale.items
    .toSorted((a, b) => (a.line ?? 0) - (b.line ?? 0))
    .map((i) => ({ label: `${i.service_name}${i.options ? ` (${i.options})` : ""} × ${i.qty}`, value: formatPrice(i.price * i.qty) }));
  const words = wordsOf(me.org);
  const reward = sale.reward ?? 0;
  const discount = (sale.discount ?? 0) - reward;
  const loyalty = customer && customer.every > 0 && !sale.voided_at ? cardText(customer) : null;

  const sameDay = sale.business_day === businessDay(new Date(), me.org.timezone, me.org.day_start_hour);
  const canVoid = !sale.voided_at && (can(me, "void_any") || (sameDay && can(me, "void")));

  const text = [
    me.org.name,
    ...(words.orders && sale.order_no ? [`طلب رقم ${sale.order_no}`] : []),
    `إيصال رقم ${sale.receipt_no}، ${sale.branch_name}`,
    ...(sale.voided_at ? ["عملية ملغاة"] : []),
    time,
    "",
    ...items.map((i) => `${i.label}: ${i.value}`),
    "",
    ...(discount ? [`الخصم: ${formatPrice(discount)}`] : []),
    ...(reward ? [`مكافأة الولاء: ${formatPrice(reward)}`] : []),
    `الإجمالي: ${formatPrice(sale.total)}`,
    `الدفع: ${PAYMENTS[sale.payment]}`,
    ...(sale.barber_name ? [`${words.the}: ${sale.barber_name}`] : []),
    ...(loyalty ? ["", loyalty] : []),
  ].join("\n");

  return (
    <div className="mx-auto max-w-md">
      {query.new && !sale.voided_at && (
        <p role="status" className="mb-4 rounded-2xl bg-green-800 p-4 text-center font-bold text-white print:hidden">
          تم تسجيل العملية
        </p>
      )}
      <article className="rounded-2xl border border-line bg-white p-5 print:rounded-none print:border-0 print:p-0">
        <h1 className="text-center text-xl font-bold">{me.org.name}</h1>
        <p className="text-center text-muted">{sale.branch_name}</p>
        {words.orders && sale.order_no && <p className="mt-3 text-center text-3xl font-bold">طلب {sale.order_no}</p>}
        <p className="mt-3 text-center font-medium">إيصال رقم {sale.receipt_no}</p>
        <p className="text-center text-sm text-muted">{time}</p>
        {sale.voided_at && (
          <div className="mt-3 rounded-xl border border-red-700 p-3 text-center text-red-700">
            <p className="font-bold">عملية ملغاة</p>
            <p className="break-words">السبب: {sale.void_reason}</p>
            <p className="text-sm">
              ألغاها {sale.voided_by_name}، {formatTime(sale.voided_at, me.org.timezone)}
            </p>
          </div>
        )}
        <dl className="mt-4 border-y border-line py-2">
          {items.map((i) => (
            <Line key={i.label} {...i} />
          ))}
        </dl>
        <dl className="py-2">
          {discount + reward > 0 && (
            <>
              <Line label="قبل الخصم" value={formatPrice(sale.total + discount + reward)} />
              {discount > 0 && <Line label="الخصم" value={formatPrice(discount)} />}
              {reward > 0 && <Line label="مكافأة الولاء" value={formatPrice(reward)} />}
            </>
          )}
          <div className="text-xl font-bold">
            <Line label="الإجمالي" value={formatPrice(sale.total)} />
          </div>
          <Line label="الدفع" value={PAYMENTS[sale.payment]} />
          {sale.barber_name && <Line label={words.the} value={sale.barber_name} />}
          <Line label="الكاشير" value={sale.cashier_name} />
        </dl>
        {loyalty && <p className="mt-2 rounded-xl border border-line p-3 text-center font-medium">{loyalty}</p>}
        <p className="mt-2 text-center text-sm text-muted">هذا إيصال وليس فاتورة ضريبية</p>
      </article>
      <div className="mt-4 grid gap-2 print:hidden">
        {can(me, "sell") && (
          <Link
            href={`/sell?branch=${sale.branch_id}`}
            className="grid min-h-13 place-items-center rounded-xl bg-action font-bold text-white"
          >
            عملية جديدة
          </Link>
        )}
        <PrintButton />
      </div>
      {me.role === "owner" && (
        <section aria-label="وقت الكاميرا" className="mt-4 rounded-2xl border border-line bg-white p-4 print:hidden">
          <h2 className="font-bold">وقت الكاميرا</h2>
          <CameraTime label="التسجيل" at={sale.created_at} zone={me.org.timezone} camera={sale.branch} />
          {sale.voided_at && <CameraTime label="الإلغاء" at={sale.voided_at} zone={me.org.timezone} camera={sale.branch} />}
        </section>
      )}
      <SendReceipt text={text} customer={customer?.phone} />
      {canVoid && <VoidForm id={sale.id} />}
      {!canVoid && !sale.voided_at && (
        <p className="mt-4 text-center text-sm text-muted print:hidden">
          انتهى يوم هذه العملية. المالك فقط يقدر يلغيها.
        </p>
      )}
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-1">
      <dt className="min-w-0 break-words">{label}</dt>
      <dd className="shrink-0 font-medium">{value}</dd>
    </div>
  );
}
