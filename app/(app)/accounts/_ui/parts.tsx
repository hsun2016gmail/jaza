import Link from "next/link";
import { addMonths, formatMonth } from "@/lib/accounts";
import { formatPrice } from "@/lib/money";

export function Notice({ children }: { children: React.ReactNode }) {
  return <div className="mt-4 rounded-2xl border border-line bg-white p-4 leading-7">{children}</div>;
}

export const NotReady = () => <Notice>هذه الشاشة تتجهز حالياً. جرّب بعد شوي.</Notice>;

const button = "grid min-h-12 shrink-0 place-items-center rounded-xl border border-line bg-white px-3 text-sm font-medium text-action";

export function MonthNav({ path, month, max }: { path: string; month: string; max: string }) {
  return (
    <div className="mt-3 flex items-center gap-2">
      <Link href={`${path}?month=${addMonths(month, -1)}`} className={button}>
        الشهر السابق
      </Link>
      <p className="flex-1 text-center font-bold">{formatMonth(month)}</p>
      {month < max ? (
        <Link href={`${path}?month=${addMonths(month, 1)}`} className={button}>
          الشهر التالي
        </Link>
      ) : (
        <span className="w-20" />
      )}
    </div>
  );
}

/** سالب المبلغ يظهر بإشارة قبله، مثل: −50 ر.س */
export const money = (halalas: number) => (halalas < 0 ? `\u200e−${formatPrice(-halalas)}` : formatPrice(halalas));

export function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-1 ${strong ? "mt-1 border-t border-line pt-2 text-lg font-bold" : ""}`}>
      <dt className="min-w-0 break-words">{label}</dt>
      <dd className="font-bold whitespace-nowrap">{value}</dd>
    </div>
  );
}
