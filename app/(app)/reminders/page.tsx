import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase";
import { Notice, NotReady } from "../accounts/_ui/parts";
import { Act } from "../act";
import { DeviceAlerts } from "../device-alerts";
import { closeReminder } from "./actions";
import { isDue, readReminders, REPEATS } from "./data";

export const metadata: Metadata = { title: "التذكيرات" };

export default async function RemindersPage() {
  const db = await createClient();
  const [me, all, scheduled] = await Promise.all([requireOwner(), readReminders(), db.rpc("reminders_scheduled")]);
  if (!all) return <NotReady />;
  const time = (at: string) =>
    new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: me.org.timezone, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(at));
  const due = all.filter((r) => isDue(r));
  const next = all.filter((r) => !isDue(r));
  const stop = "font-medium text-red-700 underline";
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">التذكيرات</h1>
        <Link href="/reminders/new" className="grid min-h-11 place-items-center rounded-xl bg-action px-4 font-bold text-white">
          أضف تذكيراً
        </Link>
      </div>
      {!all.length && <Notice>ما عندك تذكيرات. أضف مثل: ادفع الإيجار، كل شهر.</Notice>}
      {due.length > 0 && (
        <section aria-labelledby="due">
          <h2 id="due" className="mt-4 font-bold">
            حان وقتها
          </h2>
          <ul className="mt-2 grid items-start gap-2 sm:grid-cols-2">
            {due.map((r) => (
              <li key={r.id} className="rounded-2xl border border-action bg-white p-4">
                <p className="font-bold break-words">{r.text}</p>
                <p className="text-sm text-muted">
                  {time(r.due_at ?? r.next_at!)}
                  {r.repeat && `، ${REPEATS[r.repeat]}`}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Act label="تم" action={closeReminder.bind(null, r.id, false)} />
                  {r.repeat && <Act label="أوقفه" action={closeReminder.bind(null, r.id, true)} className={stop} />}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {next.length > 0 && (
        <section aria-labelledby="next">
          <h2 id="next" className="mt-4 font-bold">
            الجاية
          </h2>
          <ul className="mt-2 grid items-start gap-2 sm:grid-cols-2">
            {next.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-white p-4">
                <span className="min-w-0">
                  <span className="block font-bold break-words">{r.text}</span>
                  <span className="text-sm text-muted">
                    {time(r.next_at!)}
                    {r.repeat && `، ${REPEATS[r.repeat]}`}
                  </span>
                </span>
                <Act label="أوقفه" action={closeReminder.bind(null, r.id, true)} className={`shrink-0 ${stop}`} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {scheduled.data === true ? (
        <DeviceAlerts page="التذكيرات" what="فعّلها عشان يوصلك التذكير في وقته حتى لو جازة مقفلة." />
      ) : (
        <Notice>إشعار الجوال وقت التذكير غير مفعّل في قاعدة البيانات. التذكير يظهر لك هنا وفي JAZA AI إذا حان وقته.</Notice>
      )}
    </>
  );
}
