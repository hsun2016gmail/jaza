import type { Metadata } from "next";
import Link from "next/link";
import { requireCan } from "@/lib/auth";
import { supabaseEnv } from "@/lib/env";
import type { PrepQueue } from "@/lib/prep";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import { Notice, NotReady } from "../accounts/_ui/parts";
import { readBranches } from "../stock/data";
import { switchPrep } from "./actions";
import { Board } from "./board";

export const metadata: Metadata = { title: "شاشة التحضير" };

export default async function PrepPage({ searchParams }: PageProps<"/prep">) {
  const [{ branch: wanted }, me, branches] = await Promise.all([searchParams, requireCan("prep"), readBranches()]);
  if (me.org.prep_on === undefined) return <NotReady />;
  const owner = me.role === "owner";
  if (!me.org.prep_on) {
    return (
      <>
        <h1 className="text-xl font-bold">شاشة التحضير</h1>
        <Notice>
          {owner
            ? "افتحها على جوال أو آيباد عند التحضير. كل طلب يسجله الكاشير يظهر فيها لحاله برقمه وأصنافه، والموظف يضغط «جاهز» لما يخلص. أعطِ الموظف دور «باريستا» من الفريق والصلاحيات."
            : "الشاشة موقوفة. اطلب من المالك يشغّلها."}
          {owner && (
            <form action={switchPrep.bind(null, true)}>
              <button className="mt-3 min-h-12 w-full rounded-xl bg-action font-bold text-white">شغّل شاشة التحضير</button>
            </form>
          )}
        </Notice>
      </>
    );
  }
  const branch = branches.find((b) => b.id === wanted && UUID.test(b.id)) ?? branches[0];
  if (!branch) return <Notice>{owner ? "أضف فرعاً أول." : "فرعك موقوف حالياً. تواصل مع المالك."}</Notice>;

  const db = await createClient();
  const [{ data, error }, session] = await Promise.all([db.rpc("prep_queue", { p_branch_id: branch.id }), db.auth.getSession()]);
  if (error) throw new Error(`تعذر قراءة طلبات التحضير: ${error.message}`);
  return (
    <>
      {branches.length > 1 && (
        <nav aria-label="اختر الفرع" className="mb-5 flex flex-wrap gap-2">
          {branches.map((b) => (
            <Link
              key={b.id}
              href={`/prep?branch=${b.id}`}
              aria-current={b.id === branch.id ? "true" : undefined}
              className="grid min-h-11 place-items-center rounded-xl border border-line bg-white px-4 font-medium aria-[current]:border-action aria-[current]:bg-action aria-[current]:text-white"
            >
              {b.name}
            </Link>
          ))}
        </nav>
      )}
      {/* الشاشة تتحدث كل ثوانٍ طول اليوم، فتقرأ من قاعدة البيانات مباشرة باسم المستخدم نفسه بدون المرور على الاستضافة */}
      <Board
        key={branch.id}
        branch={branch}
        first={data as PrepQueue}
        pager={!!me.org.pager_on}
        api={{ ...supabaseEnv(), token: session.data.session?.access_token ?? "" }}
      />
      {owner && me.org.pager_on !== undefined && (
        <Link href="/prep/pager" className="mt-10 flex min-h-12 w-fit items-center gap-2 rounded-xl border border-line bg-white px-4 font-medium text-action">
          بيجر العملاء: {me.org.pager_on ? "شغال" : "متوقف"}
        </Link>
      )}
      {owner && (
        <form action={switchPrep.bind(null, false)} className="mt-3">
          <button className="min-h-11 rounded-xl border border-line bg-white px-4 font-medium text-muted">أوقف شاشة التحضير</button>
        </form>
      )}
    </>
  );
}
