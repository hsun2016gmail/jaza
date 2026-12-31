import type { Metadata } from "next";
import Link from "next/link";
import { requireMe } from "@/lib/auth";
import { businessDay, formatDay } from "@/lib/day";
import { Notice, NotReady } from "../accounts/_ui/parts";
import { Act } from "../act";
import { DeviceAlerts } from "../device-alerts";
import { setTask } from "./actions";
import { readTasks, whoOf, type Task } from "./data";

export const metadata: Metadata = { title: "المهام" };

export default async function TasksPage() {
  const [me, tasks] = await Promise.all([requireMe(), readTasks()]);
  if (!tasks) return <NotReady />;
  const owner = me.role === "owner";
  const today = businessDay(new Date(), me.org.timezone, me.org.day_start_hour);
  const open = tasks.filter((t) => !t.done_at);
  const done = tasks.filter((t) => t.done_at).toSorted((a, b) => b.done_at!.localeCompare(a.done_at!));
  const late = (t: Task) => !t.done_at && !!t.due_day && t.due_day < today;
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">المهام</h1>
        {owner && (
          <Link href="/tasks/new" className="grid min-h-11 place-items-center rounded-xl bg-action px-4 font-bold text-white">
            أضف مهمة
          </Link>
        )}
      </div>
      {!open.length && <Notice>{owner ? "ما فيه مهام مفتوحة. أضف مهمة لموظف أو فرع، وتشوف هنا إذا خلصت." : "ما عليك مهام الآن."}</Notice>}
      <ul className="mt-4 grid items-start gap-2 sm:grid-cols-2">
        {open.map((t) => (
          <li key={t.id} className={`rounded-2xl border bg-white p-4 ${late(t) ? "border-red-700" : "border-line"}`}>
            <h2 className="font-bold break-words">{t.title}</h2>
            {t.details && <p className="mt-1 leading-7 break-words whitespace-pre-line">{t.details}</p>}
            <p className="mt-1 text-sm text-muted">
              {owner && `${whoOf(t)}${t.due_day ? "، " : ""}`}
              {t.due_day && <span className={late(t) ? "font-bold text-red-700" : ""}>{late(t) ? "متأخرة من " : t.due_day === today ? "اليوم" : "قبل نهاية "}{t.due_day !== today && formatDay(t.due_day)}</span>}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Act label="تمت" action={setTask.bind(null, t.id, "done")} />
              {owner && <Act label="ألغِها" action={setTask.bind(null, t.id, "cancelled")} className="font-medium text-red-700 underline" />}
            </div>
          </li>
        ))}
      </ul>
      {done.length > 0 && (
        <details className="mt-4 rounded-2xl border border-line bg-white p-4">
          <summary className="min-h-8 cursor-pointer font-bold">تمت في آخر 7 أيام: {done.length}</summary>
          <ul className="divide-y divide-line">
            {done.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block break-words">{t.title}</span>
                  <span className="text-sm text-muted">{t.done_by_name}</span>
                </span>
                <Act label="رجّعها" action={setTask.bind(null, t.id, "open")} className="shrink-0 border border-line font-medium text-action" />
              </li>
            ))}
          </ul>
        </details>
      )}
      {!owner && <DeviceAlerts page="المهام" what="فعّلها عشان يوصلك إشعار لما يرسل لك المالك مهمة." />}
    </>
  );
}
