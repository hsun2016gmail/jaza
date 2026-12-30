import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { clock, shiftText, type MyDay } from "@/lib/attendance";
import { requireMe } from "@/lib/auth";
import { businessDay, formatDay } from "@/lib/day";
import { createClient } from "@/lib/supabase";
import { notReady } from "../accounts/data";
import { NotReady } from "../accounts/_ui/parts";
import { AttendButtons } from "./button";

export const metadata: Metadata = { title: "الحضور والانصراف" };

export default async function AttendPage() {
  const [me, { data, error }] = await Promise.all([requireMe(), createClient().then((db) => db.rpc("my_attendance"))]);
  if (me.role === "owner") redirect("/manage/attendance");
  if (notReady(error)) return <NotReady />;
  if (error) throw new Error(`تعذر قراءة الحضور: ${error.message}`);
  const my = data as MyDay;
  return (
    <div className="mx-auto max-w-md">
      <section className="rounded-2xl border border-line bg-white p-5 text-center">
        <h1 className="text-xl font-bold">الحضور والانصراف</h1>
        <p className="mt-1 text-muted">{formatDay(businessDay(new Date(), me.org.timezone, me.org.day_start_hour))}</p>
        <p className="mt-4 text-2xl font-bold">{my.away ? `طالع مؤقتاً من ${clock(my.away)}` : my.in ? `أنت في الدوام من ${clock(my.in)}` : "ما أنت في الدوام"}</p>
        {my.shift && <p className="mt-1 text-muted">دوامك من {shiftText(my.shift)}</p>}
        {my.place ? (
          <>
            <AttendButtons kinds={my.away ? ["back"] : !my.in ? ["in"] : my.away === undefined ? ["out"] : ["away", "out"]} />
            <p className="mt-3 text-sm leading-6 text-muted">
              نقرأ موقعك لحظة الضغط فقط، ويظهر للمالك مكان تسجيلك وكم متراً تبعد عن {me.branch.name}. ما نتتبعك بعدها.
            </p>
          </>
        ) : (
          <p className="mt-4 rounded-xl bg-page p-4 leading-7">المالك ما حدد موقع الفرع للحين، فما تقدر تسجّل.</p>
        )}
      </section>
      {my.today.length > 0 && (
        <section aria-labelledby="today" className="mt-4 rounded-2xl border border-line bg-white p-4">
          <h2 id="today" className="font-bold">
            تسجيلات اليوم
          </h2>
          <ul className="mt-2 grid gap-1">
            {my.today.map((r) => (
              <li key={r.id}>
                حضور {clock(r.in)}، {r.out ? `انصراف ${clock(r.out)}` : "ما سجّلت انصراف"}
                {r.breaks?.map((b) => (
                  <span key={b.id} className="block text-sm text-muted">
                    طلعت {clock(b.out)}، {b.back ? `رجعت ${clock(b.back)}` : "ما سجّلت رجوع"}
                  </span>
                ))}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted">فيه وقت غلط؟ كلّم المالك يصححه.</p>
        </section>
      )}
    </div>
  );
}
