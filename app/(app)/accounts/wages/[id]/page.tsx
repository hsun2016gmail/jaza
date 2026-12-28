import Link from "next/link";
import { notFound } from "next/navigation";
import { addMonths, formatMonth, formatPercent } from "@/lib/accounts";
import { requireOwner } from "@/lib/auth";
import { formatPrice } from "@/lib/money";
import { formatTime } from "@/lib/sales";
import { createClient } from "@/lib/supabase";
import { payWorker, voidAdjustment, voidPayroll } from "../../actions";
import { getMonth, monthParam, today } from "../../data";
import { Confirm } from "../../_ui/confirm";
import { Line, money, MonthNav, Notice, NotReady } from "../../_ui/parts";

type Adjustment = {
  id: string;
  kind: "advance" | "deduction";
  amount: number;
  note: string;
  business_day: string;
  voided_at: string | null;
  voided_by_name: string | null;
  void_reason: string | null;
};

const outline = "grid min-h-12 place-items-center rounded-xl border border-line bg-white px-3 text-center font-medium text-action";

export default async function WorkerPage({ params, searchParams }: PageProps<"/accounts/wages/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const month = monthParam(query.month);
  const max = today().slice(0, 7);
  const db = await createClient();
  const [me, report, barber, found] = await Promise.all([
    requireOwner(),
    getMonth(month),
    db.from("barbers").select("name").eq("id", id).maybeSingle(),
    db
      .from("pay_adjustments")
      .select("id, kind, amount, note, business_day, voided_at, voided_by_name, void_reason")
      .eq("barber_id", id)
      .gte("business_day", `${month}-01`)
      .lt("business_day", `${addMonths(month, 1)}-01`)
      .order("created_at")
      .overrideTypes<Adjustment[], { merge: false }>(),
  ]);
  if (!barber.data) notFound();
  if (!report) return <NotReady />;
  if (found.error) throw new Error(`تعذر قراءة السلف: ${found.error.message}`);
  const w = report.workers.find((x) => x.barber_id === id);
  const here = `/accounts/wages/${id}`;
  const back = `${here}?month=${month}`;

  return (
    <div className="mx-auto max-w-md">
      <Link href={`/accounts/wages?month=${month}`} className="inline-grid min-h-11 place-items-center font-medium text-action">
        كل العمال
      </Link>
      <h1 className="text-xl font-bold break-words">{barber.data.name}</h1>
      <MonthNav path={here} month={month} max={max} />

      {!w ? (
        <Notice>ما له حساب في هذا الشهر.</Notice>
      ) : (
        <section aria-label="المستحق" className="mt-4 rounded-2xl border border-line bg-white p-4">
          <dl>
            <Line label="الراتب" value={formatPrice(w.salary)} />
            <Line label={`النسبة: ${formatPercent(w.percent_bp)} من ${formatPrice(w.sales)}`} value={formatPrice(w.commission)} />
            {w.advances > 0 && <Line label="السلف" value={money(-w.advances)} />}
            {w.deductions > 0 && <Line label="الخصومات" value={money(-w.deductions)} />}
            <Line label={w.net < 0 ? "باقي على العامل" : "المستحق"} value={formatPrice(Math.abs(w.net))} strong />
          </dl>
          <div className="mt-4">
            {w.payroll_id ? (
              <div role="status" className="rounded-xl bg-page p-3 leading-7">
                <p className="font-bold text-green-800">انصرف الراتب</p>
                <p className="text-sm text-muted">
                  {formatTime(w.paid_at!, me.org.timezone)}، {w.paid_by_name}
                </p>
                <Confirm
                  reason
                  label="تراجع عن الصرف"
                  text="يرجع الشهر مفتوحاً وينحسب من جديد. استخدمه إذا سجّلت الصرف بالغلط."
                  submit="أكد التراجع"
                  action={voidPayroll.bind(null, w.payroll_id, back)}
                />
              </div>
            ) : !w.has_terms ? (
              <p className="leading-7 text-red-700">حدد راتبه أو نسبته أولاً.</p>
            ) : month >= max ? (
              <p className="text-sm leading-6 text-muted">الصرف يتسجّل بعد نهاية الشهر، عشان تكمل النسبة. لو عطيته شيئاً الآن سجّله سلفة.</p>
            ) : w.net < 0 ? (
              <p className="leading-7 text-red-700">السلف والخصومات أكثر من المستحق. ألغِ الزايد هنا وسجّله في الشهر اللي بعده.</p>
            ) : (
              <Confirm
                label="سجّل صرف الراتب"
                text={`تأكد أنك سلّمت ${barber.data.name} مبلغ ${formatPrice(w.net)} عن ${formatMonth(month)}. بعدها ينقفل حساب الشهر.`}
                submit="نعم، سلّمته"
                action={payWorker.bind(null, id, month, w.net)}
              />
            )}
          </div>
        </section>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        {!w?.payroll_id && (
          <Link href={`${here}/add?month=${month}`} className={outline}>
            سلفة أو خصم
          </Link>
        )}
        <Link href={`${here}/terms?month=${month}`} className={outline}>
          الراتب والنسبة
        </Link>
      </div>

      {found.data.length > 0 && (
        <section aria-label="السلف والخصومات" className="mt-5">
          <h2 className="font-bold">السلف والخصومات</h2>
          <ul className="mt-2 grid gap-2">
            {found.data.map((a) => (
              <li key={a.id} className="rounded-2xl border border-line bg-white p-4">
                <p className={`flex justify-between gap-3 font-medium ${a.voided_at ? "text-muted line-through" : ""}`}>
                  <span>{a.kind === "advance" ? "سلفة" : "خصم"}</span>
                  <span>{formatPrice(a.amount)}</span>
                </p>
                <p className="text-sm break-words text-muted">
                  {a.business_day.replaceAll("-", "/")}
                  {a.note && `، ${a.note}`}
                </p>
                {a.voided_at ? (
                  <p className="text-sm break-words text-red-700">
                    ملغي: {a.void_reason} ({a.voided_by_name})
                  </p>
                ) : (
                  !w?.payroll_id && (
                    <Confirm reason label="إلغاء" text="يبقى مكتوباً مع السبب، وما ينحسب." submit="أكد الإلغاء" action={voidAdjustment.bind(null, a.id, back)} />
                  )
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
