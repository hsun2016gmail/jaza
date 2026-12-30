import type { Metadata } from "next";
import Link from "next/link";
import { clock, daysOf, duration, shiftOn, shiftText, totalsOf, type Employee } from "@/lib/attendance";
import { monthParam, today as getToday } from "../../accounts/data";
import { Line, MonthNav, NotReady, Notice } from "../../accounts/_ui/parts";
import { getBranches } from "../data";
import { getAttendance } from "./data";

export const metadata: Metadata = { title: "البصمة والحضور" };

export default async function AttendancePage({ searchParams }: PageProps<"/manage/attendance">) {
  const month = monthParam((await searchParams).month);
  const [staff, branches] = await Promise.all([getAttendance(month), getBranches()]);
  if (!staff) return <NotReady />;
  const today = getToday();
  const missing = branches.filter((b) => b.active && b.lat == null);
  const inside = staff.filter((e) => e.rows.some((r) => r.here));
  return (
    <>
      <h1 className="text-xl font-bold">البصمة والحضور</h1>
      {missing.length > 0 && (
        <Notice>
          <p>حدد موقع الفرع عشان يقدر موظفوه يسجّلون حضورهم:</p>
          <p className="mt-2 flex flex-wrap gap-2">
            {missing.map((b) => (
              <Link key={b.id} href={`/manage/branches/${b.id}`} className="grid min-h-11 place-items-center rounded-xl border border-line px-4 font-medium text-action">
                {b.name}
              </Link>
            ))}
          </p>
        </Notice>
      )}
      <MonthNav path="/manage/attendance" month={month} max={today.slice(0, 7)} />
      {month === today.slice(0, 7) && staff.length > 0 && (
        <p role="status" className="mt-4 font-medium">
          {inside.length ? `في الدوام الآن: ${inside.map((e) => (e.rows.some((r) => r.here && r.breaks?.some((b) => !b.back)) ? `${e.name} (طالع مؤقتاً)` : e.name)).join("، ")}` : "ما فيه أحد في الدوام الآن"}
        </p>
      )}
      {staff.length === 0 && (
        <Notice>
          كل موظف يسجّل من حسابه.{" "}
          <Link href="/manage/cashiers/new" className="font-medium text-action underline">
            أضف مستخدماً
          </Link>
        </Notice>
      )}
      <ul className="mt-4 grid gap-3 lg:grid-cols-2">
        {staff.map((e) => (
          <Card key={e.id} e={e} month={month} today={today} />
        ))}
      </ul>
      <p className="mt-4 text-sm leading-6 text-muted">
        التأخير يظهر لك فقط وما ينقص من الراتب. إذا تبغى تخصم، سجّله من الرواتب والنسب. التأخير 5 دقائق أو أقل ما ينحسب.
      </p>
    </>
  );
}

function Card({ e, month, today }: { e: Employee; month: string; today: string }) {
  const t = totalsOf(daysOf(e, month, today));
  const shift = shiftOn(e.shifts, today);
  const now = e.rows.filter((r) => r.day >= today);
  return (
    <li>
      <Link href={`/manage/attendance/${e.id}?month=${month}`} prefetch={false} className="block h-full rounded-2xl border border-line bg-white p-4">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block font-bold break-words">{e.name}</span>
            <span className="block text-sm text-muted">{e.branch}</span>
          </span>
          {month === today.slice(0, 7) && e.active && (
            <span className={`shrink-0 text-sm font-medium ${now.length ? "text-green-800" : "text-muted"}`}>
              {now.length ? `حضر ${clock(now[0].in)}` : "ما حضر اليوم"}
            </span>
          )}
          {!e.active && <span className="shrink-0 text-sm font-medium text-red-700">موقوف</span>}
        </span>
        <span className={`mt-1 block text-sm ${shift ? "text-muted" : "font-medium text-action"}`}>{shift ? `الدوام من ${shiftText(shift)}` : "حدد دوامه"}</span>
        <dl className="mt-3 rounded-xl bg-page px-3 py-2">
          <Line label="أيام الحضور" value={String(t.present)} />
          <Line label="الساعات" value={duration(t.minutes)} />
          {t.away > 0 && <Line label="خارج المحل" value={duration(t.away)} />}
          <Line label="التأخير" value={t.lateDays ? `${duration(t.late)} في ${t.lateDays} يوم` : "لا يوجد"} />
          <Line label="الغياب" value={t.absent ? `${t.absent} يوم` : "لا يوجد"} />
          {!!e.refused?.length && <Line label="محاولات من خارج الفرع" value={String(e.refused.length)} />}
          {t.forgot > 0 && <Line label="نسي الانصراف" value={`${t.forgot} مرة`} />}
        </dl>
      </Link>
    </li>
  );
}
