/** اللي يشوفه العميل عن طلبه. بدون أسعار ولا أسماء. */
export type PagerView = {
  name: string;
  logo_id: string | null;
  branch: string;
  order_no: number;
  /** رسالة الجاهزية من المالك. فاضية = الجاهزة */
  message: string;
  status: "waiting" | "ready" | "voided";
  ahead: number;
  /** دقائق التجهيز المعتادة، أو null إذا ما فيه ما يكفي للتقدير */
  usual: number | null;
};
export type OrderPager = { token: string; ready: boolean; opened: boolean; devices: number; sent: number };
export type PagerNumbers = { orders: number; opened: number; sent: number; failed: number };
/** null = الطلب بدون بيجر أو تنبّه من قبل */
export type Notified = { devices: number; sent: number } | null;

export const TOKEN = /^[0-9a-f]{40}$/;
export const READY_TEXT = "تفضّل للاستلام.";

export const aheadText = (n: number) => (n === 0 ? "طلبك هو التالي" : n === 1 ? "قبلك طلب واحد" : n === 2 ? "قبلك طلبان" : n <= 10 ? `قبلك ${n} طلبات` : `قبلك ${n} طلباً`);

/** يخبر الموظف: يكفي التنبيه، أو ينادي الرقم بصوته؟ */
export function notifiedText(orderNo: number, n: Notified) {
  if (!n) return "";
  if (n.sent) return `طلب ${orderNo}: أرسلنا التنبيه لجوال العميل.`;
  return n.devices ? `طلب ${orderNo}: ما انرسل التنبيه. نادِ العميل.` : `طلب ${orderNo}: العميل ما فعّل الإشعارات. نادِ رقمه.`;
}
