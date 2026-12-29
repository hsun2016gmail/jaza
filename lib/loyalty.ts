import { formatPrice } from "./money.ts";

/** بطاقة العميل. value قيمة المكافأة بالهللة، و every عدد الأختام المطلوبة. */
export type Card = { phone: string; name: string; stamps: number; every: number; value: number; token?: string; reward?: string };

/** «قهوة مجانية» إذا سمّاها المالك، أو قيمة الخصم. */
export const rewardText = (c: Pick<Card, "reward" | "value">) => c.reward || `خصم حتى ${formatPrice(c.value)}`;

export const hasReward = (c: Pick<Card, "every" | "stamps">) => c.every > 0 && c.stamps >= c.every;

/** رصيد العميل للإيصال ورسالة الواتساب. */
export const cardText = (c: Card) =>
  hasReward(c)
    ? `بطاقة الولاء: مبروك! لك ${rewardText(c)} في زيارتك الجاية`
    : `بطاقة الولاء: ${c.stamps} من ${c.every}، والمكافأة ${rewardText(c)}`;
