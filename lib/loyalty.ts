import { formatPrice } from "./money.ts";

/** بطاقة العميل. value قيمة المكافأة بالهللة، و every عدد الأختام المطلوبة. */
export type Card = { phone: string; name: string; stamps: number; every: number; value: number };

export const hasReward = (c: Card) => c.every > 0 && c.stamps >= c.every;

/** رصيد العميل للإيصال ورسالة الواتساب. */
export const cardText = (c: Card) =>
  hasReward(c)
    ? `بطاقة الولاء: مبروك! لك خصم حتى ${formatPrice(c.value)} في زيارتك الجاية`
    : `بطاقة الولاء: ${c.stamps} من ${c.every}، والمكافأة خصم حتى ${formatPrice(c.value)}`;
