import { formatPrice } from "@/lib/money";
import { List } from "../_ui/list";
import { getBranches, getServices } from "../data";

export default async function ServicesPage() {
  const [services, branches] = await Promise.all([getServices(), getBranches()]);
  return (
    <List
      title="الخدمات"
      href="/manage/services"
      add="أضف خدمة"
      empty="أضف أول خدمة، مثل قص شعر، مع سعرها."
      rows={services.map((s) => ({
        id: s.id,
        title: s.name,
        side: formatPrice(s.price),
        active: s.active,
        note: branches
          .flatMap((b) => {
            const own = s.prices.find((p) => p.branch_id === b.id);
            return own ? [`${b.name}: ${formatPrice(own.price)}`] : [];
          })
          .join("، "),
      }))}
    />
  );
}
