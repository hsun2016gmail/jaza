export const PAYMENTS = { cash: "كاش", card: "شبكة", transfer: "تحويل" } as const;
export type Payment = keyof typeof PAYMENTS;

export type Sale = {
  id: string;
  branch_id: string;
  branch_name: string;
  receipt_no: number;
  order_no?: number | null;
  barber_name: string | null;
  cashier_name: string;
  payment: Payment;
  /** بعد الخصم */
  total: number;
  discount?: number;
  /** جزء المكافأة من الخصم */
  reward?: number;
  /** نقاط كسبها العميل من هذه العملية */
  points?: number | null;
  customer_id?: string | null;
  created_at: string;
  business_day: string;
  voided_at: string | null;
  voided_by_name: string | null;
  void_reason: string | null;
};

export const formatTime = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
