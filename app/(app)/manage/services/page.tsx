import { wordsOf } from "@/lib/activity";
import { requireOwner } from "@/lib/auth";
import { formatPrice } from "@/lib/money";
import { List } from "../_ui/list";
import { getBranches, getServices } from "../data";

export default async function ServicesPage() {
  const [me, services, branches] = await Promise.all([requireOwner(), getServices(), getBranches()]);
  const words = wordsOf(me.org);
  return (
    <List
      title={words.items}
      href="/manage/services"
      add={words.add}
      empty={words.first}
      rows={services.map((s) => ({
        id: s.id,
        title: s.name,
        side: formatPrice(s.price),
        active: s.active,
        photo: s.photo_id,
        note: [
          s.category,
          ...branches.flatMap((b) => {
            const own = s.prices.find((p) => p.branch_id === b.id);
            return own ? [`${b.name}: ${formatPrice(own.price)}`] : [];
          }),
        ]
          .filter(Boolean)
          .join("، "),
      }))}
    />
  );
}
