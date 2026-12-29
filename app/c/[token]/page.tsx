import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasReward, rewardText, type Card } from "@/lib/loyalty";
import { origin } from "@/lib/origin";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import { Qr } from "../../qr";
import { ShopLogo } from "../../shop-logo";

export const metadata: Metadata = { title: "بطاقة الولاء", robots: { index: false }, referrer: "no-referrer" };

type Shown = Omit<Card, "phone"> & { org: string; activity: string | null; logo: string | null };

const STAMPS: Record<string, string> = {
  cafe: "M5 10h11v6a4 4 0 01-4 4H9a4 4 0 01-4-4zM16 11.5h1.5a2.5 2.5 0 010 5H16M8 4v2.5M10.5 4v2.5M13 4v2.5",
  barber: "M6 9a2.5 2.5 0 100-5 2.5 2.5 0 000 5M6 20a2.5 2.5 0 100-5 2.5 2.5 0 000 5M8 7.8L20 18M8 16.2L20 6",
};
const STAR = "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.900-.8z";

/** بطاقة العميل من رابطه، بدون دخول. الموظف لو صوّر الرمز وهو داخل حسابه يشوف زر البيع. */
export default async function CardPage({ params }: PageProps<"/c/[token]">) {
  const { token } = await params;
  if (!UUID.test(token)) notFound();
  const db = await createClient();
  const [site, { data, error }, staff] = await Promise.all([
    origin(),
    db.rpc("public_card", { p_token: token }),
    db.rpc("customer_by_card", { p_token: token }).then((r) => !r.error && !!r.data),
  ]);
  if (error) throw new Error(`تعذر قراءة البطاقة: ${error.message}`);
  if (!data) notFound();
  const card = data as Shown;
  const done = Math.min(card.stamps, card.every);
  const columns = card.every > 5 && card.every <= 10 ? Math.ceil(card.every / 2) : Math.min(card.every, 5); // صفّان متوازنان
  const rewards = card.every > 0 ? Math.floor(card.stamps / card.every) : 0;

  return (
    <main className="mx-auto max-w-sm px-4 py-6">
      {staff && (
        <Link href={`/sell?card=${token}`} className="mb-4 grid min-h-13 place-items-center rounded-xl bg-action font-bold text-white">
          سجّل عملية لهذا العميل
        </Link>
      )}
      <article className="overflow-hidden rounded-3xl bg-ink text-white shadow-xl">
        <header className="flex items-center gap-3 p-5">
          {card.logo && <ShopLogo id={card.logo} className="size-12 shrink-0 rounded-xl bg-white p-1" />}
          <h1 className="min-w-0 flex-1 text-lg font-bold break-words">{card.org}</h1>
          {card.every > 0 && (
            <p className="shrink-0 text-end text-sm text-[#d8c9bf]">
              الأختام
              <span className="block text-xl font-bold text-white">
                {done} من {card.every}
              </span>
            </p>
          )}
        </header>
        {card.every > 0 ? (
          <div aria-hidden className="bg-[#3a2c22] px-5 py-6">
            <div className="mx-auto flex flex-wrap justify-center gap-3" style={{ maxWidth: columns * 60 - 12 }}>
            {Array.from({ length: card.every }, (_, i) => (
              <span
                key={i}
                className={`grid size-12 place-items-center rounded-full border-2 ${i < done ? "border-[#e0bd97] bg-[#e0bd97] text-ink" : "border-[#7d6a5c] text-[#7d6a5c]"}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-7">
                  <path d={STAMPS[card.activity ?? ""] ?? STAR} />
                </svg>
              </span>
            ))}
            </div>
          </div>
        ) : (
          <p className="bg-[#3a2c22] p-5 text-center">نظام الولاء متوقف حالياً في هذا المحل.</p>
        )}
        {card.every > 0 && (
          <dl className="grid grid-cols-2 gap-4 p-5">
            {card.name && <Info label="الاسم" value={card.name} />}
            <Info label="المكافأة" value={rewardText(card)} />
            <Info label="المكافآت المتاحة" value={rewards ? String(rewards) : "لا يوجد بعد"} />
          </dl>
        )}
        {hasReward(card) && <p className="mx-5 rounded-xl bg-green-800 p-3 text-center font-bold">مبروك! مكافأتك جاهزة في زيارتك الجاية</p>}
        <div className="p-5 text-center">
          <Qr text={`${site}/c/${token}`} label="رمز بطاقتك" className="mx-auto size-44 rounded-2xl" />
          <p className="mt-3 text-sm text-[#d8c9bf]">ورّ الرمز للكاشير وقت الدفع، أو أعطه رقم جوالك</p>
        </div>
      </article>
      <p className="mt-4 text-center text-sm text-muted">احفظ رابط هذه الصفحة، وتتحدث أختامك كل مرة تفتحها.</p>
    </main>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-[#e0bd97]">{label}</dt>
      <dd className="font-bold break-words">{value}</dd>
    </div>
  );
}
