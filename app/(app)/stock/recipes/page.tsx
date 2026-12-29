import Link from "next/link";
import { wordsOf } from "@/lib/activity";
import { requireOwner } from "@/lib/auth";
import { formatQty } from "@/lib/stock";
import { Notice, NotReady } from "../../accounts/_ui/parts";
import { getServices } from "../../manage/data";
import { readStock } from "../data";
import { readRecipes } from "./data";

export default async function RecipesPage() {
  const [me, items, services] = await Promise.all([requireOwner(), readStock(), getServices()]);
  if (!items) return <NotReady />;
  const recipes = await readRecipes();
  const words = wordsOf(me.org);
  return (
    <>
      <h1 className="text-xl font-bold">مكونات {words.items}</h1>
      <p className="mt-1 leading-7 text-muted">حدد كم ينقص من كل صنف مع البيعة الواحدة. اللي بدون مكونات ما ينقص شيئاً.</p>
      {items.length === 0 && (
        <Notice>
          أضف أصناف المخزون أولاً.{" "}
          <Link href="/stock/new" className="font-medium text-action underline">
            أضف صنفاً
          </Link>
        </Notice>
      )}
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {services
          .filter((s) => s.active)
          .map((s) => {
            const base = recipes.filter((r) => r.service_id === s.id && r.choice === "");
            const more = recipes.some((r) => r.service_id === s.id && r.choice !== "");
            const names = base.flatMap((r) => {
              const item = items.find((i) => i.id === r.item_id);
              return item ? [`${item.name} ${formatQty(r.qty, item.unit)}`] : [];
            });
            if (more) names.push("وفروق الأنواع والإضافات");
            return (
              <li key={s.id}>
                <Link href={`/stock/recipes/${s.id}`} prefetch={false} className="block min-h-16 rounded-2xl border border-line bg-white p-4">
                  <span className="block font-medium break-words">{s.name}</span>
                  <span className="block text-sm break-words text-muted">{names.length ? names.join("، ") : "بدون مكونات"}</span>
                </Link>
              </li>
            );
          })}
      </ul>
    </>
  );
}
