import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase";
import { Notice, NotReady } from "../../accounts/_ui/parts";
import { notReady } from "../../accounts/data";

export const metadata: Metadata = { title: "سجل العمليات" };

const PAGE = 100;
type Row = { id: number; user_name: string; action: string; detail: string; created_at: string };

export default async function LogPage({ searchParams }: PageProps<"/ai/log">) {
  const { before } = await searchParams;
  const db = await createClient();
  let query = db.from("audit_log").select("id, user_name, action, detail, created_at").order("id", { ascending: false }).limit(PAGE + 1);
  if (typeof before === "string" && /^\d{1,15}$/.test(before)) query = query.lt("id", before);
  const [me, { data, error }] = await Promise.all([requireOwner(), query]);
  if (notReady(error)) return <NotReady />;
  if (error) throw new Error(`تعذر قراءة السجل: ${error.message}`);
  const rows = (data as Row[]).slice(0, PAGE);
  const time = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: me.org.timezone, dateStyle: "medium", timeStyle: "short" });
  return (
    <>
      <h1 className="text-xl font-bold">سجل العمليات</h1>
      <p className="mt-1 leading-7 text-muted">المهام والتذكيرات وديون العملاء: مين سوّى وش ومتى. ما ينحذف ولا يتعدل.</p>
      {!rows.length && <Notice>ما فيه عمليات مسجّلة.</Notice>}
      <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white px-4 empty:hidden">
        {rows.map((r) => (
          <li key={r.id} className="py-3">
            <p className="break-words">
              <span className="font-bold">{r.user_name}</span> {r.action}
              {r.detail && `: ${r.detail}`}
            </p>
            <p className="text-sm text-muted">{time.format(new Date(r.created_at))}</p>
          </li>
        ))}
      </ul>
      {data!.length > PAGE && (
        <Link href={`/ai/log?before=${rows.at(-1)!.id}`} className="mt-3 inline-grid min-h-11 place-items-center font-medium text-action underline">
          الأقدم
        </Link>
      )}
    </>
  );
}
