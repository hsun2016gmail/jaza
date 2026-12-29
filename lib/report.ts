import type { Payment } from "./sales";

export type ReportSale = {
  id: string;
  branch_id: string;
  branch_name: string;
  receipt_no: number;
  barber_id: string | null;
  barber_name: string | null;
  payment: Payment;
  /** بعد الخصم */
  total: number;
  discount?: number;
  created_at: string;
  voided_at: string | null;
  voided_by_name: string | null;
  void_reason: string | null;
};

export type Summary<T = ReportSale> = {
  total: number;
  discount: number;
  count: number;
  payments: Record<Payment, number>;
  /** الأعلى مبيعاً أولاً */
  barbers: { id: string; name: string; count: number; total: number }[];
  voided: T[];
  voidedTotal: number;
};

type Counted = Pick<ReportSale, "barber_id" | "barber_name" | "payment" | "total" | "discount" | "voided_at">;
/** الملغاة ما تدخل في أي إجمالي، وتنعرض لحالها. */
export function summarize<T extends Counted>(sales: T[]): Summary<T> {
  const s: Summary<T> = {
    total: 0,
    discount: 0,
    count: 0,
    payments: { cash: 0, card: 0, transfer: 0 },
    barbers: [],
    voided: [],
    voidedTotal: 0,
  };
  const barbers = new Map<string, Summary["barbers"][number]>();
  for (const sale of sales) {
    if (sale.voided_at) {
      s.voided.push(sale);
      s.voidedTotal += sale.total;
      continue;
    }
    s.total += sale.total;
    s.discount += sale.discount ?? 0;
    s.count++;
    s.payments[sale.payment] += sale.total;
    const id = sale.barber_id ?? "none";
    const b = barbers.get(id) ?? { id, name: sale.barber_name ?? "بدون تحديد", count: 0, total: 0 };
    b.count++;
    b.total += sale.total;
    barbers.set(b.id, b);
  }
  s.barbers = [...barbers.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "ar"));
  return s;
}
