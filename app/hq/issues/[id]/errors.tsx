import { explain, placeName, type AppError } from "@/lib/errors";
import { formatTime } from "@/lib/sales";

const DAY = 86_400_000;

/** أخطاء منشأة التذكرة. اللي صار لصاحب التذكرة خلال يوم قبلها يطلع أول ومعلّم، لأنه غالباً السبب. */
export function Errors({ errors, opened }: { errors: AppError[]; opened: string }) {
  const at = Date.parse(opened);
  const list = errors
    .map((e) => ({ ...e, near: e.same && Date.parse(e.last_at) >= at - DAY && Date.parse(e.last_at) <= at + DAY }))
    .sort((a, b) => Number(b.near) - Number(a.near)); // والباقي بترتيبه: الأحدث أول
  return (
    <section aria-labelledby="errors" className="rounded-2xl border border-line bg-white p-4">
      <h2 id="errors" className="font-bold">
        أخطاء النظام عند المنشأة
      </h2>
      <p className="mt-1 text-sm text-muted">{list.length ? "آخر 30 يوماً، تتسجل لحالها." : "ما تسجّل عليها أي خطأ خلال 30 يوماً."}</p>
      <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 empty:hidden">
        {list.map((e) => (
          <li key={e.id} className={`rounded-xl border p-3 ${e.near ? "border-action" : "border-line"}`}>
            {e.near && <p className="text-sm font-bold text-action">قريب من وقت التذكرة</p>}
            <p className="font-medium">{explain(e)}</p>
            <p className="mt-1 text-sm break-words text-muted">
              {placeName(e.place)}، {e.user_name}
              {e.device && `، ${e.device}`}، {formatTime(e.last_at, "Asia/Riyadh")}
              {e.times > 1 && `، تكرر ${e.times} مرات`}
            </p>
            <details className="mt-1 text-sm">
              <summary className="flex min-h-11 cursor-pointer items-center font-medium text-action">التفاصيل للمطوّر</summary>
              <p dir="auto" className="break-words">
                {e.message}
              </p>
              <p dir="ltr" className="break-words text-muted">
                {e.place} {e.code}
              </p>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
