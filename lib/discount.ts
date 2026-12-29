import { parsePercent } from "./accounts.ts";
import { parsePrice } from "./money.ts";

export type Unit = "amount" | "percent";

/** الخصم بالهللة. الفاضي صفر، والغلط null. النسبة تنزل لأقرب هللة عشان ما تتعدى حد الكاشير. */
export function discountOf(text: string, unit: Unit, subtotal: number): number | null {
  if (!text.trim()) return 0;
  if (unit === "amount") return parsePrice(text);
  const bp = parsePercent(text);
  return bp === null ? null : Math.floor((subtotal * bp) / 10_000);
}

/** رسالة للكاشير قبل الإرسال. القرار النهائي في create_sale. */
export function discountProblem(discount: number | null, subtotal: number, maxPercent: number): string | null {
  if (discount === null) return "اكتب الخصم بشكل صحيح، مثل 5";
  if (discount && discount >= subtotal) return "الخصم لازم يكون أقل من المبلغ";
  if (discount * 100 > subtotal * maxPercent) return `أقصى خصم مسموح لك ${maxPercent}%`;
  return null;
}
