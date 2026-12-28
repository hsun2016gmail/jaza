import { CATEGORIES, totals, type BranchMonth, type Category } from "@/lib/accounts";
import { getMonth, monthParam, today } from "./data";
import { Line, money, MonthNav, NotReady } from "./_ui/parts";

export default async function MonthPage({ searchParams }: PageProps<"/accounts">) {
  const month = monthParam((await searchParams).month);
  const report = await getMonth(month);
  if (!report) return <NotReady />;
  const max = today().slice(0, 7);
  const missing = report.workers.filter((w) => !w.has_terms).map((w) => w.name);
  return (
    <>
      <h1 className="text-xl font-bold">صافي الشهر</h1>
      <MonthNav path="/accounts" month={month} max={max} />
      {missing.length > 0 && (
        <p role="status" className="mt-4 rounded-2xl border border-action bg-white p-4 leading-7">
          الرواتب ناقصة: ما تحدد راتب {missing.join("، ")}. حدده من الرواتب عشان يطلع الصافي صحيحاً.
        </p>
      )}
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        {report.branches.length > 1 && (
          <Card title={report.branches.length === 2 ? "إجمالي الفرعين" : "إجمالي الفروع"} branches={report.branches} main />
        )}
        {report.branches.map((b) => (
          <Card key={b.id} title={b.name} branches={[b]} />
        ))}
      </div>
      <p className="mt-4 text-sm leading-6 text-muted">
        {month === max && "الشهر ما انتهى: الراتب والإيجار محسوبان للشهر كامل، والمبيعات إلى الآن فقط. "}
        الراتب ينحسب على الفرع المسجّل فيه العامل. السلفة ما تنقص الصافي لأنها جزء من الراتب انصرف بدري.
      </p>
    </>
  );
}

function Card({ title, branches, main }: { title: string; branches: BranchMonth[]; main?: boolean }) {
  const t = totals(branches);
  const by = (c: Category) => branches.reduce((n, b) => n + (b.expenses[c] ?? 0), 0);
  return (
    <section
      aria-label={title}
      className={`rounded-2xl border bg-white p-4 ${main ? "border-action lg:col-span-2" : "border-line"}`}
    >
      <h2 className="font-bold">{title}</h2>
      <p className={`mt-1 text-3xl font-bold ${t.net < 0 ? "text-red-700" : ""}`}>{money(t.net)}</p>
      <dl className="mt-3 rounded-xl bg-page px-3 py-2">
        <Line label="المبيعات" value={money(t.sales)} />
        <Line label="الرواتب والنسب" value={money(-t.wages)} />
        <Line label="الإيجار والثابت" value={money(-t.fixed)} />
        {(Object.keys(CATEGORIES) as Category[]).map(
          (c) => by(c) > 0 && <Line key={c} label={CATEGORIES[c]} value={money(-by(c))} />,
        )}
        <Line label="الصافي" value={money(t.net)} strong />
      </dl>
    </section>
  );
}
