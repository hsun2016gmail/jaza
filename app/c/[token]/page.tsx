import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { origin } from "@/lib/origin";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import { Qr } from "../../qr";
import { LoyaltyCard, type ShownCard } from "../../loyalty-card";

export const metadata: Metadata = { title: "بطاقة الولاء", robots: { index: false }, referrer: "no-referrer" };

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
  return (
    <main className="mx-auto max-w-sm px-4 py-6">
      {staff && (
        <Link href={`/sell?card=${token}`} className="mb-4 grid min-h-13 place-items-center rounded-xl bg-action font-bold text-white">
          سجّل عملية لهذا العميل
        </Link>
      )}
      <LoyaltyCard card={data as ShownCard}>
        <Qr text={`${site}/c/${token}`} label="رمز بطاقتك" className="mx-auto size-44 rounded-2xl" />
      </LoyaltyCard>
      <p className="mt-4 text-center text-sm text-muted">احفظ رابط هذه الصفحة، ويتحدث رصيدك كل مرة تفتحها.</p>
    </main>
  );
}
