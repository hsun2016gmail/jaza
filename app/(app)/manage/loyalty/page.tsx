import type { Metadata } from "next";
import Link from "next/link";
import { wordsOf } from "@/lib/activity";
import { CARD_ACCENT, CARD_COLOR } from "@/lib/card-colors";
import { requireOwner } from "@/lib/auth";
import { pointsText } from "@/lib/loyalty";
import { formatPrice, latinDigits } from "@/lib/money";
import { origin } from "@/lib/origin";
import { createClient } from "@/lib/supabase";
import { whatsappLink } from "@/lib/whatsapp";
import { NotReady } from "../../accounts/_ui/parts";
import { Stamps } from "../../stamps";
import { ActionForm } from "../_ui/form";
import { saveLoyalty } from "./actions";
import { LoyaltyFields } from "./fields";
import { Forget } from "./forget";
import { readRewards } from "./rewards/data";

export const metadata: Metadata = { title: "العملاء والولاء" };

type Row = {
  id: string;
  token: string;
  phone: string;
  name: string;
  /** أو رصيد النقاط */
  stamps: number;
  visits: number;
  spent: number;
  last_day: string | null;
  matching: number;
};

export default async function LoyaltyPage({ searchParams }: PageProps<"/manage/loyalty">) {
  const query = await searchParams;
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  // الجوال محفوظ بصيغة 9665، فنشيل الصفر أو الرموز من أول الرقم
  const digits = latinDigits(search).replace(/[\s+-]/g, "");
  const term = /^\d+$/.test(digits) ? digits.replace(/^0+/, "") : search;
  const db = await createClient();
  const [site, { org }, { data, error }] = await Promise.all([origin(), requireOwner(), db.rpc("list_customers", { p_search: term })]);
  if (org.loyalty_every === undefined) return <NotReady />;
  if (error) throw new Error(`تعذر قراءة العملاء: ${error.message}`);
  const customers = data as Row[];
  const total = customers[0]?.matching ?? 0;
  const points = !!org.loyalty_points_per;
  const active = points ? (await readRewards())?.filter((r) => r.active).length : 0;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div>
        {query.saved && (
          <p
            role="status"
            className="mx-auto mb-3 max-w-md rounded-xl bg-green-800 p-3 text-center font-bold text-white"
          >
            انحفظ نظام الولاء
          </p>
        )}
        <ActionForm title="نظام الولاء" action={saveLoyalty} back="/manage/services">
          <p className="leading-7 text-muted">الكاشير يكتب جوال العميل وقت البيع أو يصوّر رمز بطاقته، والرصيد ينحسب لحاله.</p>
          <LoyaltyFields
            kind={org.loyalty_points_per ? "points" : org.loyalty_every ? "stamps" : "off"}
            every={org.loyalty_every}
            reward={org.loyalty_reward}
            value={org.loyalty_value}
            example={wordsOf(org).eg.reward}
            per={org.loyalty_points_per}
            months={org.loyalty_months}
          />
        </ActionForm>
        {org.card_color !== undefined && (
          <Link
            href="/manage/loyalty/card"
            className="mx-auto mt-4 flex min-h-16 max-w-md items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
          >
            <span>
              <span className="block font-bold">تصميم البطاقة</span>
              <span className="block text-sm text-muted">ألوان محلك وشعارك، مع معاينة.</span>
            </span>
            <span aria-hidden className="flex shrink-0">
              <span className="size-8 rounded-s-full" style={{ background: org.card_color || CARD_COLOR }} />
              <span className="size-8 rounded-e-full" style={{ background: org.card_accent || CARD_ACCENT }} />
            </span>
          </Link>
        )}
        {points && (
          <Link
            href="/manage/loyalty/rewards"
            className={`mx-auto mt-4 flex min-h-16 max-w-md items-center justify-between gap-3 rounded-2xl border bg-white p-4 ${active ? "border-line" : "border-red-700"}`}
          >
            <span>
              <span className="block font-bold">المكافآت</span>
              <span className="block text-sm text-muted">{active ? "اللي يستبدلها العميل بنقاطه." : "أضف مكافأة عشان يقدر العميل يستخدم نقاطه."}</span>
            </span>
            <span className="shrink-0 font-bold text-action">{active || "أضف"}</span>
          </Link>
        )}
      </div>

      <section aria-labelledby="customers">
        <h2 id="customers" className="text-xl font-bold">
          العملاء{total > 0 && ` (${total})`}
        </h2>
        <form className="mt-3 flex gap-2">
          <input
            name="q"
            type="search"
            aria-label="ابحث بالاسم أو الجوال"
            placeholder="ابحث بالاسم أو الجوال"
            defaultValue={search}
            className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-base"
          />
          <button className="min-h-12 rounded-xl border border-line bg-white px-5 font-medium text-action">بحث</button>
        </form>
        {customers.length === 0 && (
          <p className="mt-3 rounded-2xl border border-line bg-white p-4 text-muted">
            {search ? "ما لقينا عميلاً بهذا البحث." : "يظهر العملاء هنا بعد أول عملية مسجلة على جوال عميل."}
          </p>
        )}
        <ul className="mt-3 grid gap-3">
          {customers.map((c) => (
            <li key={c.id} className="rounded-2xl border border-line bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold break-words">{c.name || "بدون اسم"}</p>
                  <a
                    href={whatsappLink(`السلام عليكم${c.name && ` ${c.name}`}، هذه بطاقة الولاء حقتك في ${org.name}: ${site}/c/${c.token}`, c.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-grid min-h-11 place-items-center font-medium text-action"
                  >
                    <bdi dir="ltr">+{c.phone}</bdi>
                  </a>
                  <a
                    href={`/c/${c.token}`}
                    target="_blank"
                    className="ms-3 inline-grid min-h-11 place-items-center font-medium text-action"
                  >
                    بطاقته
                  </a>
                  {org.loyalty_points_per !== undefined && (
                    <Link href={`/manage/loyalty/${c.id}`} prefetch={false} className="ms-3 inline-grid min-h-11 place-items-center font-medium text-action">
                      سجله
                    </Link>
                  )}
                </div>
                <p className="shrink-0 text-end font-bold">
                  {formatPrice(c.spent)}
                  <span className="block text-sm font-normal text-muted">{c.visits} عملية</span>
                  {c.last_day && (
                    <span className="block text-sm font-normal text-muted">
                      آخرها {c.last_day.replaceAll("-", "/")}
                    </span>
                  )}
                </p>
              </div>
              {points && <p className="mt-1 text-lg font-bold">{pointsText(c.stamps)}</p>}
              {org.loyalty_every! > 0 && <Stamps stamps={c.stamps} every={org.loyalty_every!} />}
              <Forget id={c.id} name={c.name || `+${c.phone}`} />
            </li>
          ))}
        </ul>
        {total > customers.length && (
          <p className="mt-3 text-sm text-muted">يظهر آخر {customers.length} عميل. ابحث لتشوف غيرهم.</p>
        )}
      </section>
    </div>
  );
}
