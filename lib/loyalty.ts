import { formatPrice } from "./money.ts";

/** مكافأة نظام النقاط. value أقصى خصم بالهللة. */
export type Reward = { id: string; name: string; points: number; value: number };

/** بطاقة العميل. value قيمة المكافأة بالهللة، و every عدد الأختام المطلوبة. points وما بعدها لنظام النقاط فقط. */
export type Card = {
  phone: string;
  name: string;
  stamps: number;
  every: number;
  value: number;
  token?: string;
  reward?: string;
  points?: number;
  /** هللات النقطة الوحدة */
  per?: number;
  /** نقاط تنتهي في يوم expires، وهي الأقرب انتهاءً */
  expiring?: number | null;
  expires?: string | null;
  rewards?: Reward[];
};

export function pointsText(n: number) {
  if (n === 1) return "نقطة واحدة";
  if (n === 2) return "نقطتان";
  return `${n.toLocaleString("en-US")} ${n >= 3 && n <= 10 ? "نقاط" : "نقطة"}`;
}

/** «قهوة مجانية» إذا سمّاها المالك، أو قيمة الخصم. */
export const rewardText = (c: Pick<Card, "reward" | "value">) => c.reward || `خصم حتى ${formatPrice(c.value)}`;

type Balance = Pick<Card, "every" | "stamps" | "points" | "rewards">;
export const hasReward = (c: Balance) =>
  c.points === undefined ? c.every > 0 && c.stamps >= c.every : !!c.rewards?.some((r) => r.points <= c.points!);

/** نظام الولاء شغال الآن، أختاماً أو نقاطاً. */
export const isOn = (c: Pick<Card, "every" | "points">) => c.every > 0 || c.points !== undefined;

/** أقرب مكافأة ما وصلها رصيده. */
export const nextReward = (c: Pick<Card, "points" | "rewards">) =>
  c.rewards?.filter((r) => r.points > (c.points ?? 0)).sort((a, b) => a.points - b.points)[0];

/** رصيد العميل للإيصال ورسالة الواتساب. */
export function cardText(c: Card) {
  if (c.points !== undefined) {
    const next = nextReward(c);
    return `رصيد نقاطك: ${pointsText(c.points)}${hasReward(c) ? ". عندك مكافأة جاهزة في زيارتك الجاية" : next ? `، وباقي ${pointsText(next.points - c.points)} على ${next.name}` : ""}`;
  }
  return hasReward(c)
    ? `بطاقة الولاء: مبروك! لك ${rewardText(c)} في زيارتك الجاية`
    : `بطاقة الولاء: ${c.stamps} من ${c.every}، والمكافأة ${rewardText(c)}`;
}
