import type { Metadata } from "next";
import Link from "next/link";
import { wordsOf } from "@/lib/activity";
import { requireCan } from "@/lib/auth";
import type { Choice } from "@/lib/options";
import { can } from "@/lib/permissions";
import type { Card } from "@/lib/loyalty";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import { sellingStopped } from "@/lib/subscription";
import { SaleForm } from "./form";

export const metadata: Metadata = { title: "البيع" };

export default async function SellPage({ searchParams }: PageProps<"/sell">) {
  const { branch: wanted, card } = await searchParams;
  const db = await createClient();

  // رحلة وحدة لكل البيانات. قاعدة البيانات ترجع للكاشير فرعه وأسعاره فقط
  const [me, found, services, barbers, customer] = await Promise.all([
    requireCan("sell"),
    db.from("branches").select("id, name").eq("active", true).order("name"),
    db.from("services").select("*, own:branch_service_prices(branch_id, price)").eq("active", true).order("name"),
    db.from("barbers").select("*").eq("active", true).order("name"),
    // الكاشير صوّر رمز بطاقة العميل
    typeof card === "string" && UUID.test(card)
      ? db.rpc("customer_by_card", { p_token: card }).then((r) => r.data as Card | null)
      : null,
  ]);
  if (sellingStopped(me.org)) return <Notice>ما تقدر تسجّل عمليات جديدة حالياً.</Notice>;
  const error = found.error ?? services.error ?? barbers.error;
  if (error) throw new Error(`تعذر قراءة بيانات البيع: ${error.message}`);
  const words = wordsOf(me.org);
  const branches = found.data!;
  const branch = branches.find((b) => b.id === wanted) ?? branches[0];
  if (!branch) {
    return (
      <Notice>
        {me.role === "owner" ? (
          <>
            عشان تبدأ البيع: أضف فرعك، ثم {words.items}{!me.org.sell_without_worker && `، ثم ${words.all}`}.
            <Link
              href="/manage/branches/new"
              className="mt-3 grid min-h-12 place-items-center rounded-xl bg-action font-bold text-white"
            >
              أضف فرعاً
            </Link>
          </>
        ) : (
          "فرعك موقوف حالياً. تواصل مع المالك."
        )}
      </Notice>
    );
  }

  const team = barbers.data!
    .filter((b) => b.branch_id === branch.id && b.sells !== false)
    .map((b) => ({ id: b.id as string, name: b.name as string }));
  const priced = services.data!.map((s) => ({
    id: s.id as string,
    name: s.name as string,
    photo: (s.photo_id ?? null) as string | null,
    category: (s.category ?? "") as string,
    sizes: (s.sizes ?? []) as Choice[],
    extras: (s.extras ?? []) as Choice[],
    price: (s.own as { branch_id: string; price: number }[]).find((o) => o.branch_id === branch.id)?.price ?? s.price,
  }));

  return (
    <>
      {branches.length > 1 && (
        <nav aria-label="اختر الفرع" className="mb-5 flex flex-wrap gap-2">
          {branches.map((b) => (
            <Link
              key={b.id}
              href={`/sell?branch=${b.id}`}
              aria-current={b.id === branch.id ? "true" : undefined}
              className="grid min-h-11 place-items-center rounded-xl border border-line bg-white px-4 font-medium aria-[current]:border-action aria-[current]:bg-action aria-[current]:text-white"
            >
              {b.name}
            </Link>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">عملية جديدة في {branch.name}</h1>
        {me.org.sheet_on && (
          <Link href={`/sell/sheet?branch=${branch.id}`} className="grid min-h-11 place-items-center rounded-xl border border-action bg-white px-4 font-bold text-action">
            مبيعات اليوم
          </Link>
        )}
      </div>
      {priced.length === 0 || (team.length === 0 && !me.org.sell_without_worker) ? (
        <Notice>
          {priced.length === 0 ? words.none : `ما فيه ${words.one} مضاف لهذا الفرع.`}{" "}
          {me.role === "owner" ? "أضفها من الإدارة ثم ارجع للبيع." : "اطلب من المالك إضافتها."}
        </Notice>
      ) : (
        <SaleForm
          key={`${branch.id}${customer?.token ?? ""}`}
          customer={customer}
          branchId={branch.id}
          services={priced}
          barbers={team}
          words={words}
          loyalty={!!(me.org.loyalty_every || me.org.loyalty_points_per)}
          optional={!!me.org.sell_without_worker}
          maxDiscount={me.org.cashier_max_discount === undefined || !can(me, "discount") ? 0 : me.role === "owner" ? 100 : me.org.cashier_max_discount}
        />
      )}
    </>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <div className="mt-4 rounded-2xl border border-line bg-white p-4 leading-7">{children}</div>;
}
