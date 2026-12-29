import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { pointsText } from "@/lib/loyalty";
import { formatPrice } from "@/lib/money";
import { NotReady } from "../../../accounts/_ui/parts";
import { List } from "../../_ui/list";
import { readRewards } from "./data";

export const metadata: Metadata = { title: "المكافآت" };

export default async function Rewards() {
  const [rewards] = await Promise.all([readRewards(), requireOwner()]);
  if (!rewards) return <NotReady />;
  return (
    <List
      title="المكافآت"
      href="/manage/loyalty/rewards"
      add="أضف مكافأة"
      empty="أضف أول مكافأة، وحدد كم نقطة تحتاج. تظهر للعميل في بطاقته وللكاشير لما يكفي الرصيد."
      rows={rewards.map((r) => ({ id: r.id, title: r.name, note: `خصم حتى ${formatPrice(r.value)}`, side: pointsText(r.points), active: r.active }))}
    />
  );
}
