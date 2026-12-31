import type { Metadata } from "next";
import Link from "next/link";
import { formatPrice } from "@/lib/money";
import { Notice, NotReady } from "../accounts/_ui/parts";
import { Act } from "../act";
import { setStaff } from "./actions";
import { readDebts, requireDebts } from "./data";

export const metadata: Metadata = { title: "ديون العملاء" };

export default async function DebtsPage() {
  const [me, all] = await Promise.all([requireDebts(), readDebts()]);
  if (!all) return <NotReady />;
  const open = all.filter((d) => d.balance > 0);
  const paid = all.filter((d) => d.balance === 0);
  const sum = (key: "balance" | "late") => open.reduce((n, d) => n + d[key], 0);
  const branches = new Set(all.map((d) => d.branch)).size > 1;
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">ديون العملاء</h1>
        <Link href="/debts/new" className="grid min-h-11 place-items-center rounded-xl bg-action px-4 font-bold text-white">
          عميل جديد
        </Link>
      </div>
      {all.length === 0 ? (
        <Notice>ما فيه ديون مسجّلة. إذا أخذ العميل وقال أدفع بعدين، سجّله هنا.</Notice>
      ) : (
        <dl className="mt-4 rounded-2xl border border-action bg-white p-4 font-bold">
          <div className="flex justify-between gap-3">
            <dt>الباقي على العملاء</dt>
            <dd>{formatPrice(sum("balance"))}</dd>
          </div>
          {sum("late") > 0 && (
            <div className="mt-1 flex justify-between gap-3 text-red-700">
              <dt>فات موعده</dt>
              <dd>{formatPrice(sum("late"))}</dd>
            </div>
          )}
        </dl>
      )}
      <ul className="mt-3 grid items-start gap-2 sm:grid-cols-2">
        {[...open, ...paid].map((d) => (
          <li key={d.id}>
            <Link href={`/debts/${d.id}`} prefetch={false} className={`flex items-start justify-between gap-3 rounded-2xl border bg-white p-4 ${d.late ? "border-red-700" : "border-line"}`}>
              <span className="min-w-0">
                <span className="block font-bold break-words">{d.name}</span>
                <span className="block text-sm text-muted">
                  {d.phone && <bdi dir="ltr">+{d.phone}</bdi>}
                  {branches && `${d.phone ? "، " : ""}${d.branch}`}
                </span>
                {d.late > 0 && <span className="block text-sm font-bold text-red-700">متأخر {formatPrice(d.late)}</span>}
              </span>
              <span className={`shrink-0 font-bold ${d.balance ? "" : "text-green-800"}`}>{d.balance ? formatPrice(d.balance) : "مسدد"}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm leading-6 text-muted">
        هذا دفتر للمتابعة فقط، وما يدخل في المبيعات ولا الصافي. سجّل البيعة في شاشة البيع مرة وحدة: لما يدفع العميل، أو وقت البيع.
      </p>
      {me.role === "owner" && (
        <section aria-labelledby="staff" className="mt-4 rounded-2xl border border-line bg-white p-4">
          <h2 id="staff" className="font-bold">
            الكاشير {me.org.debts_staff ? "يقدر يسجّل الديون" : "ما يشوف الديون"}
          </h2>
          <p className="mt-1 mb-3 leading-7 text-muted">إذا سمحت له، كل من عنده صلاحية البيع يشوف ديون فرعه ويسجّل الدين والسداد في نفس اليوم.</p>
          <Act label={me.org.debts_staff ? "أوقفها عن الكاشير" : "اسمح للكاشير"} action={setStaff.bind(null, !me.org.debts_staff)} className="border border-line font-medium text-action" />
        </section>
      )}
    </>
  );
}
