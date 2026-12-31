import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCan } from "@/lib/auth";
import { addDays, businessDay } from "@/lib/day";
import { formatPrice } from "@/lib/money";
import { can } from "@/lib/permissions";
import { canReadSheets } from "@/lib/read-sheet";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import { sellingStopped, STOPPED } from "@/lib/subscription";
import { SheetForm, VoidSheet } from "./form";

export const metadata: Metadata = { title: "مبيعات اليوم" };

type Sheets = {
  sheets: { id: string; day: string; barber: string; by: string; count: number; total: number; card: number; cash: number; transfer: number }[];
  live: { barber_id: string; day: string; n: number; total: number }[];
};

export default async function SheetPage({ searchParams }: PageProps<"/sell/sheet">) {
  const [{ branch: wanted, saved }, me, db] = await Promise.all([searchParams, requireCan("sell"), createClient()]);
  if (!me.org.sheet_on) redirect("/sell");
  const [branches, barbers] = await Promise.all([
    db.from("branches").select("id, name").eq("active", true).order("name"),
    db.from("barbers").select("id, name, branch_id").eq("active", true).neq("sells", false).order("name"),
  ]);
  if (branches.error || barbers.error) throw new Error(`تعذر قراءة الفروع: ${(branches.error ?? barbers.error)!.message}`);
  const branch = branches.data.find((b) => b.id === wanted) ?? branches.data[0];
  if (!branch || sellingStopped(me.org)) return <p className="rounded-2xl border border-line bg-white p-4">{branch ? STOPPED : "ما فيه فرع مفعّل"}.</p>;
  const { data, error } = await db.rpc("branch_sheets", { p_branch_id: branch.id });
  if (error) throw new Error(`تعذر قراءة الأوراق: ${error.message}`);
  const { sheets, live } = data as Sheets;
  const today = businessDay(new Date(), me.org.timezone, me.org.day_start_hour);
  const dayName = (d: string) => (d === today ? "اليوم" : "أمس");
  return (
    <div className="mx-auto max-w-md">
      {branches.data.length > 1 && (
        <nav aria-label="اختر الفرع" className="mb-4 flex flex-wrap gap-2">
          {branches.data.map((b) => (
            <Link
              key={b.id}
              href={`/sell/sheet?branch=${b.id}`}
              aria-current={b.id === branch.id ? "true" : undefined}
              className="grid min-h-11 place-items-center rounded-xl border border-line bg-white px-4 font-medium aria-[current]:border-action aria-[current]:bg-action aria-[current]:text-white"
            >
              {b.name}
            </Link>
          ))}
        </nav>
      )}
      {typeof saved === "string" && UUID.test(saved) && sheets[0] && (
        <p role="status" className="mb-4 rounded-xl bg-green-800 p-4 font-bold text-white">
          انحفظت مبيعات {sheets[0].barber}: {formatPrice(sheets[0].total)}
        </p>
      )}
      <SheetForm
        key={`${branch.id}${String(saved)}`} // بعد الحفظ يبدأ فاضي
        branch={branch}
        barbers={barbers.data.filter((b) => b.branch_id === branch.id)}
        days={[[today, "اليوم"], [addDays(today, -1), "أمس"]]}
        live={live}
        photo={canReadSheets()}
        owner={me.role === "owner"}
        request={randomUUID()}
      />
      {sheets.length > 0 && (
        <section aria-labelledby="sheets" className="mt-4 rounded-2xl border border-line bg-white p-4">
          <h2 id="sheets" className="font-bold">
            المسجّل اليوم وأمس
          </h2>
          <ul className="divide-y divide-line">
            {sheets.map((s) => (
              <li key={s.id} className="py-3">
                <p className="flex justify-between gap-3 font-bold">
                  <span className="min-w-0 break-words">
                    {s.barber}، {dayName(s.day)}
                  </span>
                  <span className="shrink-0">{formatPrice(s.total)}</span>
                </p>
                <p className="text-sm text-muted">
                  العمليات: {s.count}. {[["شبكة", s.card], ["كاش", s.cash], ["تحويل", s.transfer]].filter(([, v]) => v).map(([k, v]) => `${k} ${formatPrice(+v)}`).join("، ")}. سجّلها {s.by}
                </p>
                {(can(me, "void_any") || (can(me, "void") && s.day === today)) && <VoidSheet branch={branch.id} id={s.id} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      {me.role === "owner" && (
        <Link href="/sell/sheet/whatsapp" className="mt-4 flex min-h-12 items-center justify-between rounded-2xl border border-line bg-white px-4 font-bold text-action">
          مبيعات الواتساب
          <span className="text-sm font-normal text-muted">مراجعة وربط الأرقام</span>
        </Link>
      )}
      <Link href={`/sell?branch=${branch.id}`} className="mt-4 grid min-h-11 place-items-center font-medium text-action">
        رجوع للبيع
      </Link>
    </div>
  );
}
