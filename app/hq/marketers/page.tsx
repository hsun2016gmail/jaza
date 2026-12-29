import type { Metadata } from "next";
import { NotReady } from "@/app/(app)/accounts/_ui/parts";
import { List } from "@/app/(app)/manage/_ui/list";
import { formatPrice } from "@/lib/money";
import { getMarketing } from "./data";

export const metadata: Metadata = { title: "التسويق بالعمولة" };

export default async function Marketers() {
  const data = await getMarketing();
  if (!data) return <NotReady />;
  const due = data.marketers.reduce((sum, m) => sum + Math.max(m.earned - m.paid, 0), 0);
  return (
    <>
      <List
        title="التسويق بالعمولة"
        href="/hq/marketers"
        add="أضف مسوّقاً"
        empty="أضف مسوّقاً وأرسل له رابطه. كل محل يسجّل من الرابط ويشترك، تنحسب عمولته لحالها."
        rows={data.marketers.map((m) => ({
          id: m.id,
          title: m.name,
          note: `سجّل عن طريقه ${m.joined}، واشترك ${m.paying}`,
          side: m.earned > m.paid ? `له ${formatPrice(m.earned - m.paid)}` : undefined,
          active: m.active,
        }))}
      />
      {due > 0 && <p className="mt-4 font-bold">إجمالي العمولات المستحقة: {formatPrice(due)}</p>}
    </>
  );
}
