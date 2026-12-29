import { wordsOf } from "@/lib/activity";
import { formatPrice } from "@/lib/money";
import { formatTime, PAYMENTS, type Sale } from "@/lib/sales";
import type { Shop } from "@/lib/shop";
import { Qr } from "./qr";
import { ShopLogo } from "./shop-logo";

export type Item = { service_name: string; price: number; qty: number; options?: string; line?: number };

export const linesOf = (items: Item[]) =>
  items
    .toSorted((a, b) => (a.line ?? 0) - (b.line ?? 0))
    .map((i) => ({
      label: `${i.service_name}${i.options ? ` (${i.options})` : ""} × ${i.qty}`,
      value: formatPrice(i.price * i.qty),
    }));

type PaperSale = Pick<
  Sale,
  | "branch_name"
  | "receipt_no"
  | "order_no"
  | "barber_name"
  | "payment"
  | "total"
  | "discount"
  | "reward"
  | "created_at"
  | "voided_at"
> &
  Partial<Pick<Sale, "void_reason" | "voided_by_name">> & { items: Item[] };

/** ورقة الإيصال. cashier للموظفين فقط: نسخة العميل ما تعرض الكاشير ولا سبب الإلغاء. link نسخته الرقمية. */
export function Paper({
  org,
  sale,
  loyalty,
  cashier,
  link,
}: {
  org: Shop & { name: string; timezone: string; activity?: string };
  sale: PaperSale;
  loyalty?: string | null;
  cashier?: string;
  link?: string | null;
}) {
  const items = linesOf(sale.items);
  const words = wordsOf(org);
  const reward = sale.reward ?? 0;
  const discount = (sale.discount ?? 0) - reward;
  const phones = [org.contact_phone, org.contact_phone2].filter((p) => p);
  return (
    <article className="rounded-2xl border border-line bg-white p-5 print:rounded-none print:border-0 print:p-0">
      {org.logo_id && <ShopLogo id={org.logo_id} className="mx-auto mb-2 max-h-24 max-w-40" />}
      <h1 className="text-center text-xl font-bold">{org.name}</h1>
      <p className="text-center text-muted">{sale.branch_name}</p>
      {words.orders && sale.order_no && <p className="mt-3 text-center text-3xl font-bold">طلب {sale.order_no}</p>}
      <p className="mt-3 text-center font-medium">إيصال رقم {sale.receipt_no}</p>
      <p className="text-center text-sm text-muted">{formatTime(sale.created_at, org.timezone)}</p>
      {sale.voided_at && (
        <div className="mt-3 rounded-xl border border-red-700 p-3 text-center text-red-700">
          <p className="font-bold">عملية ملغاة</p>
          {cashier && (
            <>
              <p className="break-words">السبب: {sale.void_reason}</p>
              <p className="text-sm">
                ألغاها {sale.voided_by_name}، {formatTime(sale.voided_at, org.timezone)}
              </p>
            </>
          )}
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
        {cashier && <Line label="الكاشير" value={cashier} />}
      </dl>
      {loyalty && <p className="mt-2 rounded-xl border border-line p-3 text-center font-medium">{loyalty}</p>}
      {org.receipt_note && <p className="mt-2 text-center break-words whitespace-pre-line">{org.receipt_note}</p>}
      {(org.address || phones.length > 0 || org.cr_number) && (
        <div className="mt-2 border-t border-line pt-2 text-center text-sm break-words">
          {org.address && <p>{org.address}</p>}
          {phones.length > 0 && (
            <p>
              للتواصل:{" "}
              {phones.map((p, i) => (
                <span key={p}>
                  {i > 0 && "، "}
                  <a href={`tel:${p}`} className="inline-block py-1">
                    <bdi dir="ltr">{p}</bdi>
                  </a>
                </span>
              ))}
            </p>
          )}
          {org.cr_number && <p>السجل التجاري: {org.cr_number}</p>}
        </div>
      )}
      {link && (
        <div className="mt-2 text-center">
          <Qr text={link} label="باركود الإيصال" className="mx-auto size-36" />
          <p className="text-sm text-muted">صوّر الباركود لفتح نسخة الإيصال في جوالك</p>
        </div>
      )}
      <p className="mt-2 text-center text-sm text-muted">هذا إيصال وليس فاتورة ضريبية</p>
    </article>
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
