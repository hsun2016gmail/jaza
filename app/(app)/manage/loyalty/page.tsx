import type { Metadata } from "next";
import { wordsOf } from "@/lib/activity";
import { requireOwner } from "@/lib/auth";
import { formatPrice, latinDigits } from "@/lib/money";
import { origin } from "@/lib/origin";
import { createClient } from "@/lib/supabase";
import { whatsappLink } from "@/lib/whatsapp";
import { NotReady } from "../../accounts/_ui/parts";
import { Stamps } from "../../stamps";
import { saveLoyalty } from "../actions";
import { Field } from "../_ui/fields";
import { ActionForm } from "../_ui/form";
import { Forget } from "./forget";

export const metadata: Metadata = { title: "العملاء والولاء" };

type Row = {
  id: string;
  token: string;
  phone: string;
  name: string;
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
          <p className="leading-7 text-muted">
            الكاشير يكتب جوال العميل وقت البيع، وكل عملية تنحسب له ختماً. لما تكتمل الأختام يظهر زر المكافأة للكاشير.
          </p>
          <label className="flex min-h-11 items-center gap-3 font-medium">
            <input type="checkbox" name="on" defaultChecked={org.loyalty_every > 0} className="size-5 accent-action" />
            تفعيل نظام الولاء
          </label>
          <Field
            label="كم عملية للمكافأة؟"
            name="every"
            inputMode="numeric"
            defaultValue={org.loyalty_every || 9}
            hint="9 يعني العملية العاشرة عليها المكافأة."
          />
          <Field
            label="اسم المكافأة (اختياري)"
            name="reward"
            maxLength={60}
            defaultValue={org.loyalty_reward}
            hint={`يظهر للعميل في بطاقته، مثل: ${wordsOf(org).eg.reward}.`}
          />
          <Field
            label="قيمة المكافأة بالريال"
            name="value"
            inputMode="decimal"
            defaultValue={org.loyalty_value ? org.loyalty_value / 100 : ""}
            hint="ينخصم من الفاتورة حتى هذا المبلغ. لو تبغاها مجانية اكتب سعر أغلى شي تعطيه."
          />
        </ActionForm>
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
