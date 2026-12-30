import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { clock, daysOf, duration, far, shiftOn, totalsOf, WEEK, type Spot } from "@/lib/attendance";
import { formatDay } from "@/lib/day";
import { mapLink } from "@/lib/place";
import { monthParam, today as getToday } from "../../../accounts/data";
import { Line, MonthNav, NotReady } from "../../../accounts/_ui/parts";
import { Field } from "../../_ui/fields";
import { saveShift } from "../actions";
import { getAttendance } from "../data";
import { Fix } from "./fix";
import { ShiftForm } from "./shift-form";

export const metadata: Metadata = { title: "حضور الموظف" };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export default async function EmployeePage({ params, searchParams }: PageProps<"/manage/attendance/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) notFound();
  const month = monthParam(query.month);
  const staff = await getAttendance(month, id);
  if (!staff) return <NotReady />;
  const e = staff[0] ?? notFound();
  const today = getToday();
  const shift = shiftOn(e.shifts, today);
  const days = daysOf(e, month, today);
  const t = totalsOf(days);
  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/manage/attendance?month=${month}`} className="inline-grid min-h-11 place-items-center font-medium text-action">
        البصمة والحضور
      </Link>
      <h1 className="text-xl font-bold break-words">{e.name}</h1>
      <p className="text-muted">{e.branch}</p>
      {month === today.slice(0, 7) && (
        <ShiftForm key={JSON.stringify(shift)} action={saveShift.bind(null, e.id)} set={!!shift}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="بداية الدوام" name="starts" type="time" defaultValue={shift?.starts ?? ""} />
            <Field label="نهاية الدوام" name="ends" type="time" defaultValue={shift?.ends ?? ""} />
          </div>
          <fieldset>
            <legend className="font-medium">أيام الراحة</legend>
            <div className="mt-1 grid grid-cols-3 gap-x-3 sm:grid-cols-4">
              {WEEK.map((name, i) => (
                <label key={name} className="flex min-h-11 items-center gap-2">
                  <input type="checkbox" name={`off-${i}`} defaultChecked={shift?.off.includes(i)} className="size-5 accent-action" />
                  {name}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-sm leading-6 text-muted">
            يبدأ من اليوم وما يغيّر الأيام السابقة. الدوام اللي ينتهي بعد منتصف الليل عادي. فضّ الوقتين إذا دوامه غير محدد، ووقتها ما ينحسب تأخير ولا غياب.
          </p>
        </ShiftForm>
      )}
      <MonthNav path={`/manage/attendance/${e.id}`} month={month} max={today.slice(0, 7)} />
      <dl className="mt-4 rounded-2xl border border-line bg-white px-4 py-3">
        <Line label="أيام الحضور" value={String(t.present)} />
        <Line label="الساعات" value={duration(t.minutes)} />
        {t.away > 0 && <Line label="خارج المحل" value={duration(t.away)} />}
        <Line label="التأخير" value={t.lateDays ? `${duration(t.late)} في ${t.lateDays} يوم` : "لا يوجد"} />
        <Line label="الغياب" value={t.absent ? `${t.absent} يوم` : "لا يوجد"} />
        {t.forgot > 0 && <Line label="نسي الانصراف" value={`${t.forgot} مرة`} />}
      </dl>
      <div className="mt-3">
        <Fix user={e.id} label="أضف حضوراً ناقصاً" max={today} />
      </div>
      {!!e.refused?.length && (
        <details className="mt-2 rounded-2xl border border-line bg-white p-4">
          <summary className="cursor-pointer font-bold">محاولات من خارج الفرع: {e.refused.length}</summary>
          <p className="mt-2 text-sm leading-6 text-muted">ما انقبلت وما تنحسب حضوراً.</p>
          <ul className="mt-1 grid gap-1">
            {e.refused.map((x) => (
              <li key={x.id}>
                {formatDay(x.day)}، {clock(x.time)}: {x.entering ? "حضور" : "انصراف"} من بُعد {far(x.distance)}
              </li>
            ))}
          </ul>
        </details>
      )}
      <ul className="mt-2 grid gap-2">
        {days
          .filter((d) => d.state !== "none")
          .map((d) => (
            <li key={d.day} className="rounded-2xl border border-line bg-white p-4">
              <p className="flex flex-wrap justify-between gap-x-3 font-bold">
                {formatDay(d.day)}
                {d.state === "absent" && <span className="text-red-700">غائب</span>}
                {d.state === "off" && <span className="font-medium text-muted">راحة</span>}
                {d.late > 0 && <span className="text-red-700">تأخر {duration(d.late)}</span>}
              </p>
              {d.rows.map((r) => (
                <div key={r.id} className="mt-1">
                  <p>
                    حضور {clock(r.in)}، {r.out ? `انصراف ${clock(r.out)}` : r.here ? "للحين في الدوام" : <span className="font-medium text-red-700">ما سجّل انصراف</span>}
                    {r.minutes !== null && <span className="text-muted">، {duration(r.minutes)}</span>}
                  </p>
                  <Where name="الحضور" spot={r.in_at} />
                  {r.breaks?.map((b) => (
                    <p key={b.id} className="leading-7">
                      طلع {clock(b.out)}
                      {b.distance !== null && ` وهو يبعد ${far(b.distance)}`}،{" "}
                      {b.back ? `رجع ${clock(b.back)}، ${duration(b.minutes!)}` : <span className="font-medium text-red-700">{r.here ? "للحين طالع" : "ما سجّل رجوعه"}</span>}
                    </p>
                  ))}
                  <Where name="الانصراف" spot={r.out_at} />
                  {r.edits?.map((x, i) => (
                    <p key={i} className="text-sm leading-6 text-muted">
                      {x.old_in ? `صححه ${x.by}، وكان ${clock(x.old_in)}${x.old_out ? ` إلى ${clock(x.old_out)}` : " بدون انصراف"}` : `أضافه ${x.by}`}. السبب: {x.reason}
                    </p>
                  ))}
                  <Fix key={`${r.in}${r.out}`} user={e.id} label="صحّح الوقت" row={r} max={today} />
                </div>
              ))}
              {d.state === "absent" && <Fix user={e.id} label="كان حاضراً؟ أضف وقته" day={d.day} max={today} />}
            </li>
          ))}
      </ul>
    </div>
  );
}

/** من وين ضغط الموظف: كم يبعد عن دبوس الفرع، ومكانه على خرائط قوقل */
function Where({ name, spot }: { name: string; spot?: Spot | null }) {
  if (!spot) return null;
  return (
    <p className="text-sm leading-6">
      {name} من داخل نطاق الفرع، يبعد {far(spot.distance)}{" "}
      {spot.lat !== null && spot.lng !== null && (
        <a
          href={mapLink({ lat: spot.lat, lng: spot.lng })}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`مكان ${name} على الخريطة`}
          className="inline-grid min-h-11 place-items-center px-1 font-medium text-action underline"
        >
          شوف مكانه
        </a>
      )}
    </p>
  );
}
