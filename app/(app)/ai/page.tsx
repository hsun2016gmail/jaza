import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { totals } from "@/lib/accounts";
import { activeBranches, expensesIn, monthReport, salesIn } from "@/lib/ai/data";
import { insightsOf, type Insight } from "@/lib/ai/insights";
import { QUESTIONS, type Answer } from "@/lib/ai/questions";
import { requireOwner, type Me } from "@/lib/auth";
import { dashboard } from "@/lib/dashboard";
import { addDays, businessDay, formatDay } from "@/lib/day";
import { formatPrice } from "@/lib/money";
import { shortages } from "@/lib/stock";
import { money } from "../accounts/_ui/parts";
import { Icon } from "../icons";
import { readDebts } from "../debts/data";
import { isDue, readReminders } from "../reminders/data";
import { readStock } from "../stock/data";
import { readTasks, whoOf } from "../tasks/data";

export const metadata: Metadata = { title: "JAZA AI" };

const card = "min-w-0 rounded-2xl border border-line bg-white p-4 sm:p-5";

export default async function AiPage({ searchParams }: PageProps<"/ai">) {
  const [{ q }, me] = await Promise.all([searchParams, requireOwner()]);
  const asked = typeof q === "string" && Object.hasOwn(QUESTIONS, q) ? q : null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <header className="flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-ink text-[#ff7a1a]">
          <Icon name="spark" className="size-7" />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">JAZA AI</h1>
          <p className="text-muted">مدير منشأتك: وش صار، ووش يحتاج انتباهك</p>
        </div>
      </header>
      <section aria-labelledby="ask" className={card}>
        <h2 id="ask" className="font-bold">
          اسأل عن منشأتك
        </h2>
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {Object.entries(QUESTIONS).map(([id, { text }]) => (
            <li key={id}>
              <Link
                href={`/ai?q=${id}`}
                prefetch={false}
                aria-current={id === asked ? "true" : undefined}
                className="grid h-full min-h-11 place-items-center rounded-xl border border-line bg-white px-2 py-1 text-center text-sm font-medium sm:px-4 sm:text-base text-action aria-[current]:border-action aria-[current]:bg-action aria-[current]:text-white"
              >
                {text}
              </Link>
            </li>
          ))}
        </ul>
        {asked && (
          <Suspense key={asked} fallback={<p role="status" className="mt-4 text-muted">نجمع الأرقام…</p>}>
            <Answers me={me} id={asked} />
          </Suspense>
        )}
      </section>
      <Suspense fallback={<div role="status" className="h-64 animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none"><span className="sr-only">جارٍ التحميل</span></div>}>
        <Overview me={me} />
      </Suspense>
    </div>
  );
}

async function Answers({ me, id }: { me: Me; id: string }) {
  const answers = await QUESTIONS[id].ask(me);
  return (
    <div className="mt-4 grid items-start gap-3 lg:grid-cols-2">
      {answers.map((a) => (
        <AnswerCard key={a.title} {...a} />
      ))}
    </div>
  );
}

function AnswerCard({ title, main, change: c, lines, table, notes }: Answer) {
  return (
    <section aria-label={title} className="min-w-0 rounded-xl bg-page p-4">
      <h3 className="font-bold">{title}</h3>
      {main && <p className="mt-1 text-3xl font-bold">{main}</p>}
      {c && <Change {...c} />}
      {!!lines?.length && (
        <dl className="mt-3">
          {lines.map(([name, value]) => (
            <div key={name} className="flex justify-between gap-3 border-t border-line py-2">
              <dt className="min-w-0 break-words">{name}</dt>
              <dd className="shrink-0 font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {table && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted">
              <tr>
                {table.head.map((h) => (
                  <th key={h} className="py-1 pe-3 text-start font-normal whitespace-nowrap last:pe-0">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, i) => (
                <tr key={i} className="border-t border-line">
                  {row.map((cell, j) => (
                    <td key={j} className={`py-2 pe-3 last:pe-0 ${j ? "whitespace-nowrap" : "font-medium break-words"}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {notes?.map((n) => (
        <p key={n} className="mt-2 text-sm leading-6 text-muted">
          {n}
        </p>
      ))}
    </section>
  );
}

function Change({ value, than, bad, dark }: { value: number | null; than: string; bad?: boolean; dark?: boolean }) {
  const quiet = dark ? "text-[#d8c9bf]" : "text-muted";
  if (value === null) return <p className={`mt-1 text-sm ${quiet}`}>ما فيه أرقام سابقة للمقارنة</p>;
  const good = bad ? value < 0 : value > 0;
  const tone = value === 0 ? "" : good ? (dark ? "text-green-300" : "text-green-800") : dark ? "text-red-300" : "text-red-700";
  return (
    <p className={`mt-1 text-sm ${quiet}`}>
      <span className={`font-bold ${tone}`}>{value === 0 ? "نفس" : `${value > 0 ? "▲ أعلى" : "▼ أقل"} ${Math.abs(value)}%`}</span> {value === 0 ? than : `من ${than}`}
    </p>
  );
}

async function Overview({ me }: { me: Me }) {
  const now = new Date();
  const today = businessDay(now, me.org.timezone, me.org.day_start_hour);
  const last = addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  const [sales, expenses, month, lastMonth, stock, branches, tasks, debts, reminders] = await Promise.all([
    salesIn({ from: addDays(today, -28), to: today }),
    expensesIn({ from: addDays(today, -59), to: today }),
    monthReport(today.slice(0, 7)),
    monthReport(last),
    readStock(),
    activeBranches(),
    readTasks(),
    readDebts(),
    readReminders(),
  ]);
  const low = shortages(stock ?? [], branches).map((s) => (branches.length > 1 ? `${s.item.name} (${s.branch.name})` : s.item.name));
  const lateTasks = (tasks ?? []).filter((t) => !t.done_at && t.due_day && t.due_day < today).map((t) => ({ title: t.title, who: whoOf(t) }));
  const lateDebts = (debts ?? []).filter((d) => d.late > 0).toSorted((a, b) => b.late - a.late);
  const { enough, list } = insightsOf({ today, sales, expenses, month, lastMonth, low, lateTasks, lateDebts });
  const due = (reminders ?? []).filter((r) => isDue(r));
  const d = dashboard(sales, today, now);
  const alerts = list.filter((i) => i.kind === "alert");
  const spentToday = expenses.reduce((n, e) => n + (e.business_day === today ? e.amount : 0), 0);
  const t = month && totals(month.branches);
  const state = alerts.length
    ? { text: `يحتاج انتباهك: ${alerts.length}`, tone: "bg-amber-100 text-ink" }
    : enough
      ? { text: "الأمور ماشية تمام", tone: "bg-green-100 text-green-900" }
      : { text: "البيانات ما تكفي للحكم", tone: "bg-white text-ink" };
  return (
    <>
      {due.length > 0 && (
        <Link href="/reminders" className="block rounded-2xl border border-action bg-white p-4">
          <span className="block font-bold text-action">تذكيرات حان وقتها: {due.length}</span>
          <span className="block break-words text-muted">{due.slice(0, 3).map((r) => r.text).join("، ")}</span>
        </Link>
      )}
      <section aria-labelledby="day" className="rounded-2xl bg-ink p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="day" className="text-[#d8c9bf]">
            ملخص اليوم، {formatDay(today)}
          </h2>
          <p className={`rounded-lg px-3 py-1 text-sm font-bold ${state.tone}`}>{state.text}</p>
        </div>
        <p className="mt-1 text-4xl font-bold">{formatPrice(d.today.total)}</p>
        <Change value={d.todayChange} than="أمس لنفس الوقت" dark />
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-white/20 pt-4 sm:grid-cols-4">
          {[
            ["العمليات", d.today.count],
            ["مصاريف اليوم", formatPrice(spentToday)],
            ["مبيعات الشهر", t ? money(t.sales) : "غير جاهز"],
            ["صافي الشهر إلى الآن", t ? money(t.net) : "غير جاهز"],
          ].map(([name, value]) => (
            <div key={name}>
              <dt className="text-sm text-[#d8c9bf]">{name}</dt>
              <dd className="font-bold sm:text-xl">{value}</dd>
            </div>
          ))}
        </dl>
        {t && <p className="mt-3 text-sm leading-6 text-[#d8c9bf]">الصافي يحسب راتب وإيجار الشهر كامل، فيطلع قليلاً في أول الشهر.</p>}
      </section>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <List id="alerts" title="تنبيهات" items={list.filter((i) => i.kind !== "tip")} empty={enough ? "ما فيه شي يحتاج انتباهك الآن." : "نحتاج أسبوعين من المبيعات عشان نقارن وننبهك."} />
        <List id="tips" title="اقتراحات" items={list.filter((i) => i.kind === "tip")} empty="تظهر هنا بعد ما تتجمع مبيعات أربعة أسابيع." />
      </div>
      <p className="text-sm leading-6 text-muted">كل رقم هنا محسوب مباشرة من مبيعاتك ومصاريفك المسجلة. اللي ما انسجل في جازة ما يظهر.</p>
    </>
  );
}

function List({ id, title, items, empty }: { id: string; title: string; items: Insight[]; empty: string }) {
  return (
    <section aria-labelledby={id} className={card}>
      <h2 id={id} className="font-bold">
        {title}
      </h2>
      {!items.length && <p className="mt-2 leading-7 text-muted">{empty}</p>}
      <ul className="divide-y divide-line">
        {items.map((i) => (
          <li key={i.title} className="py-3">
            <h3 className={`font-bold ${i.kind === "alert" ? "text-red-700" : i.kind === "good" ? "text-green-800" : ""}`}>{i.title}</h3>
            <p className="mt-0.5 leading-7">{i.text}</p>
            {i.href && (
              <Link href={i.href} prefetch={false} className="inline-grid min-h-11 place-items-center font-medium text-action underline">
                افتحها
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
