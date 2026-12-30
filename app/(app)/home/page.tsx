import type { Metadata } from "next";
import Link from "next/link";
import { wordsOf } from "@/lib/activity";
import { isPlatformAdmin, requireOwner } from "@/lib/auth";
import { hasFeature, type Feature } from "@/lib/plans";
import { dashboard, topItems } from "@/lib/dashboard";
import { addDays, businessDay, formatDay } from "@/lib/day";
import { formatPrice } from "@/lib/money";
import { PAYMENTS, type Payment } from "@/lib/sales";
import { followUp } from "@/lib/hq";
import { shortages } from "@/lib/stock";
import { getHq } from "@/app/hq/data";
import { readStock } from "../stock/data";
import { Icon, type IconName } from "../icons";
import { WeekChart } from "./chart";
import { readItems, readReplies, readSetup, readSince } from "./data";

export const metadata: Metadata = { title: "الرئيسية" };

export default async function HomePage() {
  const now = new Date();
  // نتوقع توقيت المنشأة ونقرأ مع الحساب بنفس اللحظة، ويوم زيادة احتياطاً لو اختلف
  const guess = businessDay(now, "Asia/Riyadh", 5);
  const [me, setup, sales, items, stock, replies, platform] = await Promise.all([
    requireOwner(),
    readSetup(),
    readSince(addDays(guess, -14)),
    readItems(addDays(guess, -6)),
    readStock(),
    readReplies(),
    isPlatformAdmin().then((admin) => (admin ? getHq() : null)),
  ]);
  const due = platform?.subscribers.filter(followUp).length ?? 0;
  const open = platform?.tickets.filter((t) => !t.closed).length ?? 0;
  const words = wordsOf(me.org);
  const today = businessDay(now, me.org.timezone, me.org.day_start_hour);
  const d = dashboard(sales, today, now);
  const best = topItems(items);
  const workers = d.week.barbers.filter((b) => b.id !== "none").slice(0, 5);

  const low = shortages(stock ?? [], setup.branches);

  const steps = [
    { done: setup.branches.length > 0, name: "أضف فرعك", href: "/manage/branches/new" },
    {
      done: setup.services.length > 0,
      name: words.first.replace(".", ""),
      href: "/manage/services/new",
    },
    ...(me.org.sell_without_worker
      ? []
      : [{ done: setup.hasWorkers, name: `أضف ${words.all}`, href: "/manage/barbers/new" }]),
    { done: sales.length > 0, name: "سجّل أول عملية بيع", href: "/sell" },
  ];
  const next = steps.find((s) => !s.done);

  const has = (f: Feature) => hasFeature(me.org, f);
  const unused = [
    words.orders && has("prep") && me.org.prep_on === false && { name: "شاشة التحضير", text: "الطلب يظهر للباريستا أول ما يسجله الكاشير", href: "/prep" },
    me.org.pager_on === false && me.org.prep_on && { name: "بيجر العملاء", text: "جوال العميل ينبّهه لما يجهز طلبه", href: "/prep/pager" },
    me.org.menu_on === false && { name: "المنيو الرقمي", text: "باركود يفتح قائمتك بالصور والأسعار في جوال العميل", href: "/manage/menu" },
    has("stock") && stock?.length === 0 && { name: "المخزون", text: "كل بيعة تنقص مكوناتها، وننبهك قبل ما يخلص الصنف", href: "/stock" },
    me.org.logo_id === null && { name: "شعارك وبيانات المحل", text: "الشعار والسجل التجاري وأرقام التواصل على كل إيصال", href: "/manage/shop" },
    has("loyalty") && me.org.loyalty_every === 0 && { name: "نظام الولاء", text: "ختم مع كل عملية، ومكافأة ترجّع العميل لك", href: "/manage/loyalty" },
    me.org.cashier_max_discount === 0 && {
      name: "خصم الكاشير",
      text: "حدد أقصى نسبة يخصمها الكاشير بنفسه",
      href: "/manage/settings",
    },
    setup.services.length > 0 &&
      setup.services.every((s) => s.category === "" && !s.sizes?.length && !s.extras?.length) && {
        name: "تصنيفات وأنواع وإضافات",
        text: `افتح ${words.theItem} وأضف مثل: ${words.eg.sizes}، أو إضافة بسعر`,
        href: "/manage/services",
      },
    setup.hasWorkers &&
      !setup.hasPay && {
        name: "الرواتب والنسب",
        text: "حدد راتب ونسبة كل عامل، ويطلع لك صافي الشهر",
        href: "/accounts/wages",
      },
    setup.branches.some((b) => b.camera_name === "") && {
      name: "مراجعة الكاميرا",
      text: "اكتب اسم كاميرا الفرع، وتعرف وقت كل عملية ملغاة",
      href: "/manage/branches",
    },
  ].filter((x) => !!x);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <header className="lg:col-span-3">
        <h1 className="text-2xl font-bold">أهلاً {me.name}</h1>
        <p className="text-muted">{formatDay(today)}</p>
      </header>

      {platform?.ready && due + open > 0 && (
        <Link href="/hq" className="flex items-center gap-3 rounded-2xl border border-action bg-white p-4 lg:col-span-3">
          <Icon name="badge" className="size-7 text-action" />
          <span className="min-w-0">
            <span className="block font-bold text-action">JAZA HQ</span>
            <span className="block text-sm text-muted">
              مشاكل مفتوحة: {open}، تحتاج متابعة: {due}
            </span>
          </span>
        </Link>
      )}

      {replies > 0 && (
        <Link href="/support" className="flex items-center gap-3 rounded-2xl border border-action bg-white p-4 lg:col-span-3">
          <Icon name="help" className="size-7 text-action" />
          <span className="font-bold text-action">وصلك رد من الدعم</span>
        </Link>
      )}

      {next && (
        <section aria-labelledby="steps" className={`${card} lg:col-span-3`}>
          <h2 id="steps" className="text-lg font-bold">
            جهّز نظامك
          </h2>
          <ol className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => (
              <li key={s.href}>
                <Link
                  href={s.href}
                  aria-current={s === next ? "step" : undefined}
                  className={`flex min-h-14 items-center gap-3 rounded-xl border px-3 font-medium ${s === next ? "border-action bg-action text-white" : "border-line"} ${s.done ? "text-muted" : ""}`}
                >
                  <span
                    aria-hidden
                    className={`grid size-8 shrink-0 place-items-center rounded-full text-sm ${s.done ? "bg-green-800 text-white" : s === next ? "bg-white text-action" : "bg-page"}`}
                  >
                    {s.done ? "✓" : i + 1}
                  </span>
                  {s.name}
                  {s.done && <span className="sr-only">(تم)</span>}
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="today" className="rounded-2xl bg-ink p-5 text-white lg:col-span-2">
        <h2 id="today" className="text-[#d8c9bf]">
          مبيعات اليوم
        </h2>
        <p className="mt-1 text-4xl font-bold sm:text-5xl">{formatPrice(d.today.total)}</p>
        <Change value={d.todayChange} than="أمس لنفس الوقت" dark />
        <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-white/20 pt-4">
          {[
            ["العمليات", d.today.count],
            ["المتوسط", d.today.count ? formatPrice(Math.round(d.today.total / d.today.count)) : "0 ر.س"],
            ["ملغاة", d.today.voided.length],
          ].map(([name, value]) => (
            <div key={name}>
              <dt className="text-sm text-[#d8c9bf]">{name}</dt>
              <dd className="font-bold sm:text-xl">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <nav aria-label="إجراءات سريعة" className="grid grid-cols-2 gap-3">
        {(
          [
            ["/sell", "sell", "بيع جديد"],
            ["/expenses/new", "wallet", "سجّل مصروفاً"],
            ["/report/review", "eye", "قائمة المراجعة"],
            ["/report", "report", "تقرير اليوم"],
          ] as [string, IconName, string][]
        ).map(([href, icon, name], i) => (
          <Link
            key={href}
            href={href}
            className={`flex min-h-24 flex-col justify-between rounded-2xl border p-4 font-bold ${i ? "border-line bg-white" : "border-action bg-action text-white"}`}
          >
            <Icon name={icon} className={`size-7 ${i ? "text-action" : ""}`} />
            {name}
          </Link>
        ))}
      </nav>

      {low.length > 0 && (
        <Link href="/stock" className="flex items-center gap-3 rounded-2xl border border-red-700 bg-white p-4 lg:col-span-3">
          <Icon name="stock" className="size-7 text-red-700" />
          <span className="min-w-0">
            <span className="block font-bold text-red-700">أصناف قاربت تخلص: {low.length}</span>
            <span className="block text-sm break-words text-muted">
              {low
                .slice(0, 4)
                .map((s) => `${s.item.name}${setup.branches.length > 1 ? ` (${s.branch.name})` : ""}`)
                .join("، ")}
              {low.length > 4 && "، وغيرها"}
            </span>
          </span>
        </Link>
      )}

      <section aria-labelledby="week" className={`${card} lg:col-span-2`}>
        <h2 id="week" className="font-bold">
          آخر 7 أيام
        </h2>
        <p className="mt-1 text-2xl font-bold">{formatPrice(d.week.total)}</p>
        <Change value={d.weekChange} than="الأسبوع اللي قبله" />
        <WeekChart days={d.days} />
      </section>

      <div className="grid content-start gap-4">
        <section aria-labelledby="payments" className={card}>
          <h2 id="payments" className="font-bold">
            الدفع اليوم
          </h2>
          <Bars
            empty="ما فيه مبيعات اليوم بعد."
            rows={
              d.today.total
                ? (Object.keys(PAYMENTS) as Payment[]).map((p) => ({
                    name: PAYMENTS[p],
                    value: d.today.payments[p],
                    side: formatPrice(d.today.payments[p]),
                  }))
                : []
            }
          />
        </section>
        {setup.branches.length > 1 && (
          <section aria-labelledby="branches" className={card}>
            <h2 id="branches" className="font-bold">
              الفروع اليوم
            </h2>
            <Bars
              empty=""
              rows={setup.branches.map((b) => {
                const total = d.branches.get(b.id)?.total ?? 0;
                return { name: b.name, value: total, side: formatPrice(total) };
              })}
            />
          </section>
        )}
      </div>

      <div className="grid gap-4 lg:col-span-3 lg:grid-cols-2">
        <section aria-labelledby="best" className={card}>
          <h2 id="best" className="font-bold">
            الأكثر مبيعاً هذا الأسبوع
          </h2>
          <Bars
            empty="تظهر هنا بعد أول عملية بيع."
            rows={best.map((x) => ({ name: x.name, value: x.qty, side: `${x.qty} مرة`, note: formatPrice(x.total) }))}
          />
        </section>
        {(workers.length > 0 || !me.org.sell_without_worker) && (
          <section aria-labelledby="team" className={card}>
            <h2 id="team" className="font-bold">
              أفضل {words.all} هذا الأسبوع
            </h2>
            <Bars
              empty="تظهر هنا بعد أول عملية بيع."
              rows={workers.map((b) => ({
                name: b.name,
                value: b.total,
                side: formatPrice(b.total),
                note: `${b.count} عملية`,
              }))}
            />
          </section>
        )}
      </div>

      {unused.length > 0 && !next && (
        <section aria-labelledby="unused" className="lg:col-span-3">
          <h2 id="unused" className="font-bold">
            مزايا عندك ما استخدمتها
          </h2>
          <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {unused.map((u) => (
              <li key={u.name}>
                <Link href={u.href} className="block h-full rounded-2xl border border-line bg-white p-4">
                  <span className="font-bold text-action">{u.name}</span>
                  <span className="mt-1 block text-sm leading-6 text-muted">{u.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const card = "min-w-0 rounded-2xl border border-line bg-white p-4 sm:p-5";

function Change({ value, than, dark }: { value: number | null; than: string; dark?: boolean }) {
  if (value === null)
    return <p className={`mt-1 text-sm ${dark ? "text-[#d8c9bf]" : "text-muted"}`}>ما فيه مبيعات سابقة للمقارنة</p>;
  const tone =
    value === 0
      ? ""
      : value > 0
        ? dark
          ? "text-green-300"
          : "text-green-800"
        : dark
          ? "text-red-300"
          : "text-red-700";
  return (
    <p className={`mt-1 text-sm ${dark ? "text-[#d8c9bf]" : "text-muted"}`}>
      <span className={`font-bold ${tone}`}>
        {value === 0 ? "نفس" : `${value > 0 ? "▲ أعلى" : "▼ أقل"} ${Math.abs(value)}%`}
      </span>{" "}
      {value === 0 ? than : `من ${than}`}
    </p>
  );
}

function Bars({
  rows,
  empty,
}: {
  rows: { name: string; value: number; side: string; note?: string }[];
  empty: string;
}) {
  if (!rows.length) return <p className="mt-2 text-muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="mt-3 grid gap-3">
      {rows.map((r) => (
        <li key={r.name}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words">
              {r.name}
              {r.note && <span className="text-sm text-muted">، {r.note}</span>}
            </span>
            <span className="shrink-0 font-bold">{r.side}</span>
          </div>
          <div aria-hidden className="mt-1.5 h-2 rounded-full bg-[#f6e4d8]">
            <div className="h-2 rounded-full bg-action" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
