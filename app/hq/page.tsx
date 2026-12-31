import type { Metadata } from "next";
import Link from "next/link";
import { ACTIVITIES, isActivity } from "@/lib/activity";
import { formatMonth } from "@/lib/accounts";
import { requireHq } from "@/lib/auth";
import { formatPrice } from "@/lib/money";
import { followUp, platformStats } from "@/lib/hq";
import { whatsappLink } from "@/lib/whatsapp";
import { NotReady } from "@/app/(app)/accounts/_ui/parts";
import { today } from "@/app/(app)/accounts/data";
import type { PagerNumbers } from "@/lib/pager";
import { createClient } from "@/lib/supabase";
import { pushPublicKey } from "@/lib/push";
import { getHq } from "@/app/hq/data";
import { Alerts } from "@/app/hq/alerts";
import { PasswordRequests } from "@/app/hq/password-requests";
import { TicketBadge } from "@/app/hq/issues/badge";

export const metadata: Metadata = { title: "JAZA HQ" };

const card = "min-w-0 rounded-2xl border border-line bg-white p-4 sm:p-5";

export default async function Overview() {
  const [me, { ready, subscribers, payments, tickets }, pushKey, pagers, passwords] = await Promise.all([
    requireHq(),
    getHq(),
    pushPublicKey(),
    createClient().then((db) => db.rpc("hq_pager")),
    createClient().then((db) => db.rpc("password_requests")), // لمالك النظام فقط، وغيره ترجع له خطأ
  ]);
  const [billing, support] = [me.permissions.includes("billing"), me.permissions.includes("support")];
  if (!ready) return <NotReady />;
  const stats = platformStats(subscribers, payments, today());
  const [now, before] = stats.months;
  const due = subscribers.map(followUp).filter((x) => x !== null);
  const open = tickets.filter((t) => !t.closed);
  const activities = Map.groupBy(subscribers, (s) => (isActivity(s.activity) ? ACTIVITIES[s.activity].name : "أخرى"));
  const pager = ((pagers.data ?? []) as (PagerNumbers & { name: string; on: boolean })[]).toSorted((a, b) => b.orders - a.orders);
  const pagerSum = (k: "sent" | "failed") => pager.reduce((n, p) => n + p[k], 0);
  const active = subscribers.filter((s) => s.sales_7).toSorted((a, b) => b.sales_7! - a.sales_7!).slice(0, 5);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
      <h1 className="text-2xl font-bold lg:col-span-2">أهلاً {me.name}</h1>

      {pushKey && (
        <Alerts
          publicKey={pushKey}
          what={`يوصلك إشعار أول ما ${[me.permissions.includes("subscribers") && "يسجّل مشترك جديد", billing && "تتسجل دفعة", support && "تنفتح تذكرة أو يرد المشترك"].filter(Boolean).join("، أو ") || "يصير شي يخصك"}.`}
        />
      )}

      {me.owner && passwords.data?.length > 0 && <PasswordRequests list={passwords.data} />}

      <section aria-labelledby="income" className="rounded-2xl bg-ink p-5 text-white lg:col-span-2">
        <h2 id="income" className="text-[#d8c9bf]">
          {billing ? "دخل الاشتراكات هذا الشهر" : "المنشآت المسجلة"}
        </h2>
        <p className="mt-1 text-4xl font-bold">{billing ? formatPrice(now.income) : subscribers.length}</p>
        {billing && (
          <p className="mt-1 text-sm leading-6 text-[#d8c9bf]">
            المحصّل فعلاً. الشهر الماضي {formatPrice(before.income)}، والإجمالي {formatPrice(stats.total)}.
            <br />
            المتكرر من الاشتراكات السارية: {formatPrice(stats.mrr)} شهرياً، {formatPrice(stats.mrr * 12)} سنوياً. المنشآت: {subscribers.length}.
          </p>
        )}
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-white/20 pt-4 sm:grid-cols-4">
          {(
            [
              ["مشتركون", stats.count.active],
              ["في التجربة", stats.count.trial],
              ["منتهي", stats.count.ended],
              ["موقوف", stats.count.suspended],
            ] as const
          ).map(([name, value]) => (
            <div key={name}>
              <dt className="text-sm text-[#d8c9bf]">{name}</dt>
              <dd className="text-2xl font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="due" className={card}>
        <h2 id="due" className="font-bold">
          تحتاج متابعتك ({due.length})
        </h2>
        {due.length === 0 && <p className="mt-2 text-muted">ما فيه أحد يحتاج تواصل الآن.</p>}
        <ul className="divide-y divide-line">
          {due.map(({ subscriber: s, reason, message }) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-3">
              <Link href={`/hq/subscribers/${s.id}`} prefetch={false} className="min-w-0">
                <span className="block font-medium break-words">{s.name}</span>
                <span className="block text-sm text-muted">{reason}</span>
              </Link>
              {s.phone ? (
                <a
                  href={whatsappLink(message, s.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`راسل ${s.name} بالواتساب`}
                  className="grid min-h-11 shrink-0 place-items-center rounded-xl border border-line px-4 font-medium text-action"
                >
                  راسله
                </a>
              ) : (
                <span className="shrink-0 text-sm text-muted">بدون جوال</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {support && (
      <section aria-labelledby="open" className={card}>
        <h2 id="open" className="font-bold">
          مشاكل مفتوحة ({open.length})
        </h2>
        {open.length === 0 && <p className="mt-2 text-muted">ما فيه مشاكل مفتوحة.</p>}
        <ul className="divide-y divide-line">
          {open.slice(0, 5).map((t) => (
            <li key={t.id}>
              <Link href={`/hq/issues/${t.id}`} prefetch={false} className="block py-3">
                <span className="flex justify-between gap-3">
                  <span className="min-w-0 font-medium break-words">{t.org_name}</span>
                  <TicketBadge ticket={t} />
                </span>
                <span className="line-clamp-2 text-sm break-words text-muted">{t.message}</span>
              </Link>
            </li>
          ))}
        </ul>
        {tickets.length > 0 && (
          <Link href="/hq/issues" className="mt-1 inline-grid min-h-11 place-items-center font-medium text-action">
            كل المشاكل
          </Link>
        )}
      </section>
      )}

      {billing && (
      <Bars
        id="months"
        title="الدخل آخر 6 شهور"
        rows={stats.months.map((m) => ({ name: formatMonth(m.month), value: m.income, side: formatPrice(m.income) }))}
      />
      )}
      <Bars
        id="joined"
        title="منشآت جديدة آخر 6 شهور"
        rows={stats.months.map((m) => ({ name: formatMonth(m.month), value: m.joined, side: String(m.joined) }))}
      />

      <section aria-labelledby="use" className={card}>
        <h2 id="use" className="font-bold">
          التحويل والاستخدام
        </h2>
        <dl className="mt-3 grid gap-3">
          <div>
            <dt className="text-sm text-muted">اشتركوا بعد التجربة</dt>
            <dd className="text-xl font-bold">
              {stats.decided ? `${Math.round((stats.converted / stats.decided) * 100)}%` : "لا يوجد بعد"}
              {stats.decided > 0 && (
                <span className="text-sm font-normal text-muted">
                  {" "}
                  ({stats.converted} من {stats.decided}، والتجارب الجارية ما تنحسب)
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted">سجّلوا بيعاً آخر 7 أيام</dt>
            <dd className="text-xl font-bold">
              {stats.used} <span className="text-sm font-normal text-muted">من {subscribers.length}</span>
            </dd>
          </div>
        </dl>
      </section>
      <Bars
        id="activities"
        title="حسب النشاط"
        rows={[...activities].map(([name, list]) => ({ name, value: list.length, side: String(list.length) })).sort((a, b) => b.value - a.value)}
      />
      <Bars
        id="active"
        title="الأكثر استخداماً آخر 7 أيام"
        note="عدد العمليات فقط. مبالغ مبيعاتهم ما تظهر لك، مثل ما وعدناهم في صفحة الخصوصية."
        rows={active.map((s) => ({ name: s.name, value: s.sales_7!, side: `${s.sales_7} عملية` }))}
      />
      {pager.length > 0 && (
        <Bars
          id="pager"
          title="بيجر العملاء آخر 30 يوماً"
          note={`المنشآت المفعّلة: ${pager.filter((p) => p.on).length}. طلبات وصلها إشعار: ${pagerSum("sent")}، وما انرسل إشعارها: ${pagerSum("failed")}.`}
          rows={pager.slice(0, 5).map((p) => ({ name: p.name, value: p.orders, side: `${p.orders} طلب` }))}
        />
      )}
    </div>
  );
}

function Bars({ id, title, note, rows }: { id: string; title: string; note?: string; rows: { name: string; value: number; side: string }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <section aria-labelledby={id} className={card}>
      <h2 id={id} className="font-bold">
        {title}
      </h2>
      {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      {rows.length === 0 && <p className="mt-2 text-muted">ما فيه بيانات بعد.</p>}
      <ul className="mt-3 grid gap-3">
        {rows.map((r, i) => (
          <li key={i}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words">{r.name}</span>
              <span className="shrink-0 font-bold">{r.side}</span>
            </div>
            <div aria-hidden className="mt-1.5 h-2 rounded-full bg-[#f6e4d8]">
              <div className="h-2 rounded-full bg-action" style={{ width: `${(r.value / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
