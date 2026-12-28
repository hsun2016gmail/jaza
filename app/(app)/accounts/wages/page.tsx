import Link from "next/link";
import { formatPercent, type Worker } from "@/lib/accounts";
import { formatPrice } from "@/lib/money";
import { getMonth, monthParam, today } from "../data";
import { money, MonthNav, Notice, NotReady } from "../_ui/parts";

const terms = (w: Worker) =>
  !w.has_terms
    ? "ما تحدد راتبه"
    : [w.salary && `راتب ${formatPrice(w.salary)}`, w.percent_bp && `نسبة ${formatPercent(w.percent_bp)}`]
        .filter(Boolean)
        .join(" + ") || "بدون راتب ولا نسبة";

export default async function WagesPage({ searchParams }: PageProps<"/accounts/wages">) {
  const month = monthParam((await searchParams).month);
  const report = await getMonth(month);
  if (!report) return <NotReady />;
  const unpaid = report.workers.filter((w) => !w.payroll_id && w.net > 0).reduce((n, w) => n + w.net, 0);
  return (
    <>
      <h1 className="text-xl font-bold">الرواتب والنسب</h1>
      <MonthNav path="/accounts/wages" month={month} max={today().slice(0, 7)} />
      {report.workers.length === 0 ? (
        <Notice>
          ما فيه عمال في هذا الشهر.{" "}
          <Link href="/manage/barbers/new" className="font-medium text-action underline">
            أضف عاملاً
          </Link>
        </Notice>
      ) : (
        <>
          <p className="mt-4 flex justify-between gap-3 rounded-2xl border border-action bg-white p-4 font-bold">
            <span>باقي للعمال</span>
            <span>{formatPrice(unpaid)}</span>
          </p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {report.workers.map((w) => (
              <li key={w.barber_id}>
                <Link
                  href={`/accounts/wages/${w.barber_id}?month=${month}`}
                  prefetch={false}
                  className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
                >
                  <span className="min-w-0">
                    <span className="block font-medium break-words">{w.name}</span>
                    <span className={`block text-sm ${w.has_terms ? "text-muted" : "font-medium text-red-700"}`}>{terms(w)}</span>
                  </span>
                  <span className="shrink-0 text-end">
                    <span className={`block font-bold ${w.net < 0 ? "text-red-700" : ""}`}>{money(w.net)}</span>
                    {w.payroll_id && <span className="text-sm font-medium text-green-800">انصرف</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
