import Link from "next/link";
import { wordsOf } from "@/lib/activity";
import { requireCan } from "@/lib/auth";
import { formatQty, isLow, levelOf, shortages, shortageText } from "@/lib/stock";
import { whatsappLink } from "@/lib/whatsapp";
import { Photo } from "../../photo";
import { Notice, NotReady } from "../accounts/_ui/parts";
import { readBranches, readStock } from "./data";

export default async function StockPage() {
  const [me, items, branches] = await Promise.all([requireCan("stock"), readStock(), readBranches()]);
  if (!items) return <NotReady />;
  const owner = me.role === "owner";
  const low = shortages(items, branches);
  // الناقص أولاً، وبعده بقية الأصناف بترتيبها
  const sorted = items.toSorted((a, b) => Number(low.some((s) => s.item === b)) - Number(low.some((s) => s.item === a)));
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">المخزون</h1>
        {owner && (
          <Link href="/stock/new" className="grid min-h-11 place-items-center rounded-xl bg-action px-4 font-bold text-white">
            أضف صنفاً
          </Link>
        )}
      </div>
      {items.length === 0 && (
        <Notice>
          {owner
            ? `أضف أصنافك، مثل: ${wordsOf(me.org).eg.stock}. ثم حدد مكونات ${wordsOf(me.org).items}، وينقص المخزون لحاله مع كل بيعة.`
            : "ما فيه أصناف بعد. المالك يضيفها."}
        </Notice>
      )}
      {low.length > 0 && (
        <section aria-label="الناقص" className="mt-4 rounded-2xl border border-red-700 bg-white p-4">
          <p className="font-bold text-red-700">أصناف قاربت تخلص: {low.length}</p>
          <a
            href={whatsappLink(shortageText(me.org.name, low))}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-grid min-h-11 place-items-center rounded-xl border border-line px-4 font-medium text-action"
          >
            إرسال الناقص بالواتساب
          </a>
        </section>
      )}
      <ul className="mt-4 grid items-start gap-2 sm:grid-cols-2">
        {sorted.map((item) => (
          <li key={item.id}>
            <Link href={`/stock/${item.id}`} prefetch={false} className="flex items-start gap-3 rounded-2xl border border-line bg-white p-4">
              {item.photo_id && <Photo id={item.photo_id} className="size-16 shrink-0 rounded-xl" />}
              <span className="min-w-0 flex-1">
              <span className="flex justify-between gap-3 font-bold">
                <span className="min-w-0 break-words">{item.name}</span>
                {!item.active && <span className="shrink-0 text-sm font-medium text-red-700">موقوف</span>}
              </span>
              {branches.map((b) => {
                const qty = levelOf(item, b.id);
                const warn = item.active && isLow(item, qty);
                return (
                  <span key={b.id} className="mt-1 flex justify-between gap-3">
                    <span className="min-w-0 break-words text-muted">{b.name}</span>
                    <span className={`shrink-0 font-medium ${warn ? "text-red-700" : ""}`}>
                      {qty === null ? "ما انسجّل" : formatQty(qty, item.unit)}
                      {warn && (qty! <= 0 ? "، خلص" : "، قارب يخلص")}
                    </span>
                  </span>
                );
              })}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
