import Link from "next/link";
import { requireMe } from "@/lib/auth";
import { SUPPORT_WHATSAPP } from "@/lib/contact";
import { formatPrice } from "@/lib/money";
import { FEATURES, hasFeature, PLANS, type Feature } from "@/lib/plans";
import { whatsappLink } from "@/lib/whatsapp";

/** يعرض الشاشة إذا كانت في باقة المنشأة، وغيرها يعرض كيف يرقّي. */
export async function PlanGate({ feature, children }: { feature: Feature; children: React.ReactNode }) {
  const me = await requireMe();
  if (hasFeature(me.org, feature)) return children;
  const { name, plan } = FEATURES[feature];
  const { name: planName, price } = PLANS[plan];
  return (
    <section className="mx-auto max-w-md rounded-2xl border border-line bg-white p-5 text-center">
      <h1 className="text-xl font-bold">
        {name} في باقة {planName}
      </h1>
      {me.role === "owner" ? (
        <>
          <p className="mt-2 leading-7 text-muted">
            باقتك الآن {PLANS[me.org.plan!].name}. باقة {planName} بسعر {formatPrice(price)} شهرياً لكل فرع. وإذا سجّلت بيانات هنا من قبل، فهي محفوظة وترجع مع الترقية.
          </p>
          <a
            href={whatsappLink(`السلام عليكم، أبغى أرقّي ${me.org.name} إلى باقة ${planName} في كاشير جازة`, SUPPORT_WHATSAPP)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 grid min-h-12 place-items-center rounded-xl bg-action px-5 font-bold text-white"
          >
            رقّ باقتك بالواتساب
          </a>
          <Link href="/#plans" className="mt-2 inline-grid min-h-11 place-items-center px-3 font-medium text-action underline">
            قارن الباقات
          </Link>
        </>
      ) : (
        <p className="mt-2 leading-7 text-muted">هذه الشاشة مو في باقة المحل. كلّم المالك إذا تحتاجها.</p>
      )}
    </section>
  );
}
