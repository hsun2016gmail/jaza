import type { Metadata } from "next";
import Link from "next/link";
import { wordsOf, type Words } from "@/lib/activity";
import { requireCan } from "@/lib/auth";
import { addDays, businessDay, formatDay, isDay } from "@/lib/day";
import { formatPrice } from "@/lib/money";
import { DEFAULT_GAP, reviewItems } from "@/lib/review";
import { summarize, type Summary } from "@/lib/report";
import { PAYMENTS, type Payment } from "@/lib/sales";
import { createClient } from "@/lib/supabase";
import { reportText, whatsappLink } from "@/lib/whatsapp";
import { readSales } from "./data";
import { DayPicker } from "./day-picker";

export const metadata: Metadata = { title: "التقرير اليومي" };

export default async function ReportPage({ searchParams }: PageProps<"/report">) {
  const query = await searchParams;
  // نقرأ اليوم المتوقع مباشرة بدل انتظار إعدادات الصالون، ونعيد القراءة فقط لو طلع يوم ثاني
  const expected = isDay(query.day) ? query.day : businessDay(new Date(), "Asia/Riyadh", 5);
  const db = await createClient();
  const [me, early, found] = await Promise.all([
    requireCan("report"),
    readSales(expected),
    db.from("branches").select("id, name, active").order("name"),
  ]);
  const words = wordsOf(me.org);
  const today = businessDay(new Date(), me.org.timezone, me.org.day_start_hour);
  const day = isDay(query.day) && query.day <= today ? query.day : today;
  const sales = day === expected ? early : await readSales(day);
  if (found.error) throw new Error(`تعذر قراءة الفروع: ${found.error.message}`);
  // الفرع الموقوف يظهر فقط في الأيام اللي باع فيها
  const branches = found.data
    .map((b) => ({ ...b, sales: sales.filter((s) => s.branch_id === b.id) }))
    .filter((b) => b.active || b.sales.length > 0);
  const parts = branches.map((b) => ({ key: b.id, title: b.name, summary: summarize(b.sales), main: false }));
  if (branches.length > 1) {
    const title = branches.length === 2 ? "إجمالي الفرعين" : "إجمالي الفروع";
    parts.unshift({ key: "all", title, summary: summarize(sales), main: true });
  }

  const flagged = branches.reduce((n, b) => {
    const { voids, gaps } = reviewItems(b.sales, DEFAULT_GAP);
    return n + voids.length + gaps.length;
  }, 0);

  return (
    <>
      <h1 className="text-xl font-bold">التقرير اليومي</h1>
      <div className="mt-3 flex items-center gap-2">
        <Step day={addDays(day, -1)} label="اليوم السابق" />
        <DayPicker key={day} day={day} max={today} />
        {day < today && <Step day={addDays(day, 1)} label="اليوم التالي" />}
      </div>
      <p className="mt-3 text-muted">
        {day === today ? "اليوم، " : ""}
        {formatDay(day)}
      </p>
      <a
        href={whatsappLink(reportText(me.org.name, day, parts, words))}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 grid min-h-12 place-items-center rounded-xl border border-line bg-white px-6 font-medium text-action sm:inline-grid"
      >
        إرسال التقرير بالواتساب
      </a>
      {me.role === "owner" && (
        <Link
          href={`/report/review?day=${day}`}
          className="mt-2 grid min-h-12 place-items-center rounded-xl border border-line bg-white px-6 font-medium text-action sm:ms-2 sm:inline-grid"
        >
          قائمة المراجعة ({flagged})
        </Link>
      )}
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        {parts.map(({ key, ...part }) => (
          <Report key={key} words={words} {...part} />
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">
        اليوم يبدأ الساعة {me.org.day_start_hour || 12} {me.org.day_start_hour ? "صباحاً" : "منتصف الليل"}. العمليات الملغاة
        ما تنحسب في الإجمالي.
      </p>
    </>
  );
}

function Step({ day, label }: { day: string; label: string }) {
  return (
    <Link
      href={`/report?day=${day}`}
      className="grid min-h-12 shrink-0 place-items-center rounded-xl border border-line bg-white px-3 text-sm font-medium text-action"
    >
      {label}
    </Link>
  );
}

function Report({ title, summary: s, main, words }: { title: string; summary: Summary; main: boolean; words: Words }) {
  return (
    <section
      aria-label={title}
      className={`rounded-2xl border bg-white p-4 ${main ? "border-action lg:col-span-2" : "border-line"}`}
    >
      <h2 className="font-bold">{title}</h2>
      <p className="mt-1 flex items-baseline justify-between gap-3">
        <span className="text-3xl font-bold">{formatPrice(s.total)}</span>
        <span className="text-muted">عدد العمليات: {s.count}</span>
      </p>
      <dl className="mt-4 rounded-xl bg-page px-3 py-2">
        {(Object.keys(PAYMENTS) as Payment[]).map((p) => (
          <div key={p} className="flex justify-between gap-3 py-1">
            <dt>{PAYMENTS[p]}</dt>
            <dd className="font-bold whitespace-nowrap">{formatPrice(s.payments[p])}</dd>
          </div>
        ))}
      </dl>
      {s.discount > 0 && (
        <p className="mt-2 flex justify-between gap-3 px-3 text-sm text-muted">
          <span>خصومات (ناقصة من المبيعات)</span>
          <span className="whitespace-nowrap">{formatPrice(s.discount)}</span>
        </p>
      )}
      {s.barbers.length > 0 && (
        <table className="mt-4 w-full">
          <caption className="pb-1 text-start font-bold">مبيعات {words.all}</caption>
          <thead className="text-sm text-muted">
            <tr>
              <th className="py-1 text-start font-normal">{words.the}</th>
              <th className="py-1 text-center font-normal">العمليات</th>
              <th className="py-1 text-end font-normal">المبيعات</th>
            </tr>
          </thead>
          <tbody>
            {s.barbers.map((b) => (
              <tr key={b.id} className="border-t border-line">
                <td className="py-2 break-words">{b.name}</td>
                <td className="py-2 text-center">{b.count}</td>
                <td className="py-2 text-end font-bold whitespace-nowrap">{formatPrice(b.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {s.voided.length > 0 && (
        <details className="mt-4 border-t border-line pt-3" open={!main && s.voided.length <= 5}>
          <summary className="min-h-8 cursor-pointer font-medium text-red-700">
            ملغاة: {s.voided.length}، بقيمة {formatPrice(s.voidedTotal)}
          </summary>
          <ul className="mt-1">
            {s.voided.map((v) => (
              <li key={v.id}>
                <Link href={`/receipts/${v.id}`} className="block py-2 text-sm">
                  <span className="font-medium text-action underline">إيصال {v.receipt_no}</span>
                  {main && `، ${v.branch_name}`}، {formatPrice(v.total)}
                  <span className="block break-words text-muted">
                    {v.void_reason} ({v.voided_by_name})
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
