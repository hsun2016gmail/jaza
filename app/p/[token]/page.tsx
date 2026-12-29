import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { MarketerNumbers } from "@/lib/hq";
import { formatPrice } from "@/lib/money";
import { origin } from "@/lib/origin";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import { whatsappLink } from "@/lib/whatsapp";
import { Logo } from "../../logo";
import { Qr } from "../../qr";

export const metadata: Metadata = { title: "صفحة المسوّق", robots: { index: false }, referrer: "no-referrer" };

type Shown = MarketerNumbers & { name: string; code: string; percent: number; every_payment: boolean; active: boolean };

/** أرقام المسوّق من رابطه الخاص، بدون أسماء المشتركين. */
export default async function MarketerPage({ params }: PageProps<"/p/[token]">) {
  const { token } = await params;
  if (!UUID.test(token)) notFound();
  const [site, { data, error }] = await Promise.all([origin(), (await createClient()).rpc("public_marketer", { p_token: token })]);
  if (error) throw new Error(`تعذر قراءة صفحة المسوّق: ${error.message}`);
  if (!data) notFound();
  const m = data as Shown;
  const link = `${site}/?ref=${m.code}`;
  return (
    <main className="mx-auto max-w-md px-4 py-6">
      <div className="flex items-center gap-3">
        <Logo />
        <div className="min-w-0">
          <h1 className="text-xl font-bold break-words">أهلاً {m.name}</h1>
          <p className="text-sm text-muted">
            عمولتك {m.percent}% من {m.every_payment ? "كل دفعة اشتراك" : "أول دفعة لكل مشترك"}
          </p>
        </div>
      </div>
      <section aria-labelledby="due" className="mt-5 rounded-2xl bg-ink p-5 text-white">
        <h2 id="due" className="text-[#d8c9bf]">
          المستحق لك الآن
        </h2>
        <p className="mt-1 text-4xl font-bold">{formatPrice(Math.max(m.earned - m.paid, 0))}</p>
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/20 pt-4">
          {[
            ["سجّلوا برابطك", m.joined],
            ["اشتركوا ودفعوا", m.paying],
            ["عمولتك كلها", formatPrice(m.earned)],
            ["وصلك", formatPrice(m.paid)],
          ].map(([name, value]) => (
            <div key={name}>
              <dt className="text-sm text-[#d8c9bf]">{name}</dt>
              <dd className="text-xl font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      {m.active ? (
        <section aria-labelledby="link" className="mt-4 rounded-2xl border border-line bg-white p-5 text-center">
          <h2 id="link" className="font-bold">
            رابطك للتسويق
          </h2>
          <Qr text={link} label="باركود رابط التسويق" className="mx-auto w-full max-w-56" />
          <p dir="ltr" className="break-all">
            {link}
          </p>
          <a
            href={whatsappLink(`جرّب كاشير جازة لمحلك 14 يوماً مجاناً: ${link}`)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 grid min-h-12 place-items-center rounded-xl bg-action font-bold text-white"
          >
            شارك بالواتساب
          </a>
        </section>
      ) : (
        <p className="mt-4 rounded-2xl border border-line bg-white p-4">رابطك موقوف للتسجيلات الجديدة. تواصل مع إدارة جازة.</p>
      )}
      <p className="mt-4 text-center text-sm text-muted">هذه الصفحة خاصة فيك. لا ترسل رابطها لأحد.</p>
    </main>
  );
}
