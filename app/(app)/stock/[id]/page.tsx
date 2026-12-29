import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCan } from "@/lib/auth";
import { formatTime } from "@/lib/sales";
import { UUID } from "@/lib/shop";
import { formatQty, isLow, KINDS, levelOf, type Kind } from "@/lib/stock";
import { createClient } from "@/lib/supabase";
import { Photo } from "../../../photo";
import { ActionForm } from "../../manage/_ui/form";
import { moveStock } from "../actions";
import { readBranches, readStock } from "../data";
import { MoveFields } from "../fields";

type Move = { id: number; kind: Kind; qty: number; note: string; created_by_name: string; created_at: string; sale_id: string | null; branch: { name: string } };

export default async function ItemPage({ params, searchParams }: PageProps<"/stock/[id]">) {
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) notFound();
  const db = await createClient();
  const [me, items, branches, moves] = await Promise.all([
    requireCan("stock"),
    readStock(),
    readBranches(),
    db
      .from("stock_moves")
      .select("id, kind, qty, note, created_by_name, created_at, sale_id, branch:branches(name)")
      .eq("item_id", id)
      .order("id", { ascending: false })
      .limit(50)
      .overrideTypes<Move[], { merge: false }>(),
  ]);
  const item = items?.find((i) => i.id === id) ?? notFound();
  if (moves.error) throw new Error(`تعذر قراءة الحركات: ${moves.error.message}`);
  const owner = me.role === "owner";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        {typeof saved === "string" && Object.hasOwn(KINDS, saved) && (
          <p role="status" className="rounded-xl bg-green-800 p-3 text-center font-bold text-white">
            انحفظ: {KINDS[saved as Kind]}
          </p>
        )}
        <section aria-label="الكميات" className="rounded-2xl border border-line bg-white p-4">
          <div className="flex items-start justify-between gap-3">
            {item.photo_id && <Photo id={item.photo_id} className="size-16 shrink-0 rounded-xl" />}
            <h1 className="min-w-0 flex-1 text-xl font-bold break-words">{item.name}</h1>
            {owner && (
              <Link href={`/stock/${id}/edit`} className="grid min-h-11 shrink-0 place-items-center font-medium text-action">
                تعديل
              </Link>
            )}
          </div>
          {!item.active && <p className="font-medium text-red-700">موقوف</p>}
          <dl className="mt-1">
            {branches.map((b) => {
              const qty = levelOf(item, b.id);
              return (
                <div key={b.id} className="flex justify-between gap-3 py-1">
                  <dt className="min-w-0 break-words text-muted">{b.name}</dt>
                  <dd className={`shrink-0 text-lg font-bold ${item.active && isLow(item, qty) ? "text-red-700" : ""}`}>
                    {qty === null ? "ما انسجّل" : formatQty(qty, item.unit)}
                  </dd>
                </div>
              );
            })}
          </dl>
          {item.low_level > 0 && <p className="mt-1 text-sm text-muted">التنبيه عند {formatQty(item.low_level, item.unit)}</p>}
        </section>
        {item.active && branches.length > 0 && (
          // المفتاح يتغيّر مع كل حركة، فتبدأ الخانات فاضية برقم طلب جديد
          <div key={moves.data[0]?.id ?? 0} className="min-w-0">
          <ActionForm title="تسجيل حركة" action={moveStock.bind(null, id)} back="/stock">
            <input type="hidden" name="request" value={randomUUID()} />
            <MoveFields unit={item.unit} branches={branches} canTransfer={owner && branches.length > 1} />
          </ActionForm>
          </div>
        )}
      </div>
      <section aria-labelledby="moves">
        <h2 id="moves" className="text-lg font-bold">
          آخر الحركات
        </h2>
        {moves.data.length === 0 && <p className="mt-2 rounded-2xl border border-line bg-white p-4 text-muted">ما فيه حركات بعد. ابدأ بجرد الموجود عندك.</p>}
        <ul className="mt-2 grid gap-2">
          {moves.data.map((m) => (
            <li key={m.id} className="rounded-2xl border border-line bg-white p-3">
              <p className="flex justify-between gap-3">
                <span className="font-medium">{KINDS[m.kind]}</span>
                <bdi dir="rtl" className={`shrink-0 font-bold ${m.qty < 0 ? "text-red-700" : "text-green-800"}`}>
                  {m.qty > 0 && "+"}
                  {formatQty(m.qty, item.unit)}
                </bdi>
              </p>
              <p className="text-sm break-words text-muted">
                {branches.length > 1 && `${m.branch.name}، `}
                {m.created_by_name}، {formatTime(m.created_at, me.org.timezone)}
                {m.note && `، ${m.note}`}
              </p>
              {m.sale_id && owner && (
                <Link href={`/receipts/${m.sale_id}`} prefetch={false} className="inline-grid min-h-11 place-items-center text-sm font-medium text-action">
                  الإيصال
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
