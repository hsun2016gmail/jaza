import type { Metadata } from "next";
import Link from "next/link";
import { wordsOf } from "@/lib/activity";
import { requireOwner } from "@/lib/auth";
import { businessDay, formatDay, isDay } from "@/lib/day";
import { formatPrice } from "@/lib/money";
import { DEFAULT_GAP, duration, GAPS, reviewItems } from "@/lib/review";
import { createClient } from "@/lib/supabase";
import { notReady } from "../../accounts/data";
import type { Branch } from "../../manage/_ui/fields";
import { CameraTime } from "../camera";
import { readSales } from "../data";
import { DayPicker } from "../day-picker";
import { Mark } from "./mark";

export const metadata: Metadata = { title: "قائمة المراجعة" };

export default async function ReviewPage({ searchParams }: PageProps<"/report/review">) {
  const query = await searchParams;
  const today = businessDay(new Date(), "Asia/Riyadh", 5);
  const day = isDay(query.day) && query.day <= today ? query.day : today;
  const gap = GAPS.includes(Number(query.gap)) ? Number(query.gap) : DEFAULT_GAP;
  const db = await createClient();
  const [me, sales, found] = await Promise.all([
    requireOwner(),
    readSales(day),
    db.from("branches").select("*").order("name").overrideTypes<Branch[], { merge: false }>(),
  ]);
  if (found.error) throw new Error(`تعذر قراءة الفروع: ${found.error.message}`);
  const branches = found.data
    .map((b) => ({ ...b, ...reviewItems(sales.filter((s) => s.branch_id === b.id), gap) }))
    .filter((b) => b.voids.length + b.gaps.length > 0);
  const keys = branches.flatMap((b) => [...b.voids, ...b.gaps].map((i) => i.key));

  const marks = new Map<string, string>();
  let ready = true;
  // على دفعات، لأن القائمة تنرسل في رابط الطلب وله حد طول
  for (let i = 0; i < Math.max(keys.length, 1); i += 100) {
    const { data, error } = await db.from("review_marks").select("item_key, note").in("item_key", keys.slice(i, i + 100));
    if (notReady(error)) {
      ready = false;
      break;
    }
    if (error) throw new Error(`تعذر قراءة المراجعة: ${error.message}`);
    for (const m of data) marks.set(m.item_key, m.note);
  }
  const mark = (key: string) => ready && <Mark key={String(marks.has(key))} itemKey={key} done={marks.has(key)} note={marks.get(key) ?? ""} />;
  const left = keys.filter((k) => !marks.has(k)).length;

  return (
    <>
      <Link href={`/report?day=${day}`} className="inline-grid min-h-11 place-items-center font-medium text-action">
        التقرير اليومي
      </Link>
      <h1 className="text-xl font-bold">قائمة المراجعة</h1>
      <div className="mt-3 flex">
        <DayPicker key={day} day={day} max={today} path="/report/review" />
      </div>
      <p className="mt-3 text-muted">{formatDay(day)}</p>
      <nav aria-label="أقل فترة بدون عمليات" className="mt-3">
        <p className="text-sm text-muted">فترة بدون عمليات، من:</p>
        <div className="mt-1 grid grid-cols-4 gap-2 sm:max-w-md">
          {GAPS.map((g) => (
            <Link
              key={g}
              href={`/report/review?day=${day}&gap=${g}`}
              aria-current={g === gap ? "true" : undefined}
              className="grid min-h-11 place-items-center rounded-xl border border-line bg-white text-sm font-medium aria-[current]:border-action aria-[current]:bg-action aria-[current]:text-white"
            >
              {g} د
            </Link>
          ))}
        </div>
      </nav>

      <p role="status" className="mt-4 rounded-2xl border border-action bg-white p-4 font-bold">
        {keys.length === 0 ? "ما فيه شيء يحتاج مراجعة في هذا اليوم." : left === 0 ? "راجعت كل القائمة." : `باقي للمراجعة: ${left} من ${keys.length}`}
      </p>

      {branches.map((b) => (
        <section key={b.id} aria-label={b.name} className="mt-5">
          <h2 className="font-bold">{b.name}</h2>
          {b.camera_name === "" && (
            <Link href={`/manage/branches/${b.id}`} className="inline-grid min-h-11 place-items-center text-sm font-medium text-action underline">
              حدد اسم الكاميرا وفرق ساعتها
            </Link>
          )}
          <ul className="mt-2 grid items-start gap-2 lg:grid-cols-2">
            {b.voids.map(({ key, sale }) => (
              <li key={key} className="min-w-0 rounded-2xl border border-line bg-white p-4">
                <p className="flex justify-between gap-3 font-bold">
                  <Link href={`/receipts/${sale.id}`} prefetch={false} className="text-action underline">
                    إلغاء إيصال {sale.receipt_no}
                  </Link>
                  <span>{formatPrice(sale.total)}</span>
                </p>
                <p className="text-sm break-words text-muted">
                  ألغاها {sale.voided_by_name}: {sale.void_reason}{sale.barber_name && `. ${wordsOf(me.org).the}: ${sale.barber_name}`}
                </p>
                <CameraTime label="التسجيل" at={sale.created_at} zone={me.org.timezone} camera={b} />
                <CameraTime label="الإلغاء" at={sale.voided_at!} zone={me.org.timezone} camera={b} />
                {mark(key)}
              </li>
            ))}
            {b.gaps.map((g) => (
              <li key={g.key} className="min-w-0 rounded-2xl border border-line bg-white p-4">
                <p className="font-bold">{duration(g.minutes)} بدون عمليات</p>
                <CameraTime label="من" at={g.from} zone={me.org.timezone} camera={b} />
                <CameraTime label="إلى" at={g.to} zone={me.org.timezone} camera={b} />
                {mark(g.key)}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-5 text-sm leading-6 text-muted">
        القائمة تدلك وين تنظر، وما تثبت غلطاً على أحد. ما تشمل الوقت قبل أول عملية وبعد آخر عملية.
      </p>
    </>
  );
}
