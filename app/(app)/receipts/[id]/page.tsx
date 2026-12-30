import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { wordsOf } from "@/lib/activity";
import { requireMe } from "@/lib/auth";
import { businessDay } from "@/lib/day";
import { cardText, isOn, pointsText, type Card } from "@/lib/loyalty";
import { can } from "@/lib/permissions";
import { formatPrice } from "@/lib/money";
import { origin } from "@/lib/origin";
import type { OrderPager } from "@/lib/pager";
import { PAYMENTS, formatTime, type Sale } from "@/lib/sales";
import { createClient } from "@/lib/supabase";
import { linesOf, Paper, type Item } from "../../../receipt-paper";
import { Qr } from "../../../qr";
import { CameraTime, type Camera } from "../../report/camera";
import { PrintButton } from "./print-button";
import { ReadyButton } from "./ready-button";
import { SendReceipt } from "./send";
import { VoidForm } from "./void-form";

export const metadata: Metadata = { title: "إيصال" };

type Receipt = Sale & { branch: Camera | null; items: Item[] };

export default async function ReceiptPage({ params, searchParams }: PageProps<"/receipts/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const [site, me, { data, error }, customer, pager] = await Promise.all([
    origin(),
    requireMe(),
    db.from("sales").select("*, items:sale_items(*), branch:branches(*)").eq("id", id).maybeSingle(),
    db.rpc("sale_customer", { p_sale_id: id }).then((r) => (r.error ? null : (r.data as Card | null))), // ما فيه ولاء قبل ملفه
    db.rpc("order_pager", { p_sale_id: id }).then((r) => (r.error ? null : (r.data as OrderPager | null))),
  ]);
  if (error) throw new Error(`تعذر قراءة الإيصال: ${error.message}`);
  if (!data) notFound(); // غير موجود، أو من فرع ما يحق للمستخدم يشوفه
  const sale = data as Receipt;
  const time = formatTime(sale.created_at, me.org.timezone);

  const items = linesOf(sale.items);
  const words = wordsOf(me.org);
  const reward = sale.reward ?? 0;
  const discount = (sale.discount ?? 0) - reward;
  const loyalty = customer && isOn(customer) && !sale.voided_at ? `${sale.points ? `كسبت ${pointsText(sale.points)}. ` : ""}${cardText(customer)}` : null;

  // النسخة الرقمية تشتغل بعد ملف بيانات المحل
  const track = pager && !sale.voided_at ? `${site}/t/${pager.token}` : null;
  const link = me.org.logo_id === undefined ? null : `${site}/r/${sale.id}`;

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
    ...(loyalty ? ["", loyalty, `بطاقتك: ${site}/c/${customer!.token}`] : []),
    ...(track && !pager!.ready ? ["", `تابع طلبك: ${track}`] : []),
    ...(link ? ["", `الإيصال: ${link}`] : []),
  ].join("\n");

  return (
    <div className="mx-auto max-w-md">
      {query.new && !sale.voided_at && (
        <p role="status" className="mb-4 rounded-2xl bg-green-800 p-4 text-center font-bold text-white print:hidden">
          تم تسجيل العملية
        </p>
      )}
      {track && (
        <section aria-labelledby="pager" className="mb-4 rounded-2xl border border-line bg-white p-4 text-center print:hidden">
          <h2 id="pager" className="font-bold">
            بيجر العميل
          </h2>
          {!pager!.ready && (
            <>
              <p className="mt-1 text-muted">خلّ العميل يصوّر الرمز، ويوصله التنبيه لما يجهز طلبه.</p>
              <Qr text={track} label="رمز متابعة الطلب" className="mx-auto mt-2 size-52" />
            </>
          )}
          {can(me, "prep") && <ReadyButton id={sale.id} orderNo={sale.order_no ?? sale.receipt_no} ready={pager!.ready} />}
        </section>
      )}
      <Paper org={me.org} sale={sale} loyalty={loyalty} cashier={sale.cashier_name} link={link} />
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
          {sameDay ? "إلغاء العملية يحتاج المالك أو المشرف." : "انتهى يوم هذه العملية. إلغاؤها يحتاج المالك أو المشرف."}
        </p>
      )}
    </div>
  );
}
