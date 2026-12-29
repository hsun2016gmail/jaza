import { formatDay } from "@/lib/day";
import { formatPrice } from "@/lib/money";

type Day = { day: string; total: number; count: number };
const short = (day: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: "UTC", weekday: "long" })
    .format(new Date(`${day}T00:00:00Z`))
    .replace("يوم ", "");
const compact = (halalas: number) =>
  halalas >= 1_000_000
    ? `${(halalas / 100_000).toFixed(1).replace(".0", "")}K`
    : Math.round(halalas / 100).toLocaleString("en-US");

/** أعمدة آخر سبعة أيام. الرقم فوق كل عمود، والتفصيل باللمس أو المؤشر، ونفسه في الجدول. */
export function WeekChart({ days }: { days: Day[] }) {
  const max = Math.max(...days.map((d) => d.total), 1);
  return (
    <>
      <ul aria-label="مبيعات آخر 7 أيام" className="mt-4 grid grid-cols-7">
        {days.map((d, i) => {
          const today = i === days.length - 1;
          return (
            <li
              key={d.day}
              tabIndex={0}
              aria-label={`${formatDay(d.day)}: ${formatPrice(d.total)}، ${d.count} عملية`}
              className="group relative flex flex-col items-center rounded-lg text-center hover:bg-page"
            >
              <span
                className={`pointer-events-none absolute -top-8 z-10 hidden w-max rounded-lg bg-ink px-3 py-2 text-sm text-white group-hover:block group-focus:block ${i < 2 ? "start-0" : i > 4 ? "end-0" : ""}`}
              >
                <span className="block font-bold">{formatPrice(d.total)}</span>
                {d.count} عملية
              </span>
              <span className="flex h-40 w-full flex-col items-center justify-end border-b border-line">
                <span className="pb-1 text-xs font-medium">{compact(d.total)}</span>
                <span
                  className={`w-6 rounded-t-sm bg-action ${today ? "" : "opacity-45"}`}
                  style={{ height: d.total ? `${Math.max(2, (d.total / max) * 128)}px` : 0 }}
                />
              </span>
              <span className={`py-2 text-[11px] sm:text-sm ${today ? "font-bold" : "text-muted"}`}>
                {today ? "اليوم" : short(d.day)}
              </span>
            </li>
          );
        })}
      </ul>
      <details className="mt-1 text-sm">
        <summary className="flex min-h-11 w-fit cursor-pointer items-center font-medium text-action">عرض كجدول</summary>
        <table className="w-full">
          <thead>
            <tr className="text-muted">
              <th className="py-1 text-start font-normal">اليوم</th>
              <th className="py-1 text-start font-normal">العمليات</th>
              <th className="py-1 text-end font-normal">المبيعات (ر.س)</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.day} className="border-t border-line">
                <td className="py-2">{formatDay(d.day)}</td>
                <td className="py-2">{d.count}</td>
                <td className="py-2 text-end whitespace-nowrap">{formatPrice(d.total).replace(" ر.س", "")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
