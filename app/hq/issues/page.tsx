import type { Metadata } from "next";
import Link from "next/link";
import { TICKET_KINDS } from "@/lib/hq";
import { formatTime } from "@/lib/sales";
import { Notice, NotReady } from "@/app/(app)/accounts/_ui/parts";
import { requireHq } from "@/lib/auth";
import { getHq } from "@/app/hq/data";

export const metadata: Metadata = { title: "مشاكل المشتركين" };

export default async function Issues() {
  await requireHq("support");
  const { ready, tickets } = await getHq();
  if (!ready) return <NotReady />;
  return (
    <>
      <h1 className="text-xl font-bold">مشاكل المشتركين</h1>
      {tickets.length === 0 && <Notice>ما وصلك شي بعد. المشترك يرسل مشكلته من «الدعم والمشاكل» في قائمته، وتظهر لك هنا.</Notice>}
      <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-2 sm:grid-cols-2">
        {tickets.map((t) => (
          <li key={t.id}>
            <Link href={`/hq/issues/${t.id}`} prefetch={false} className="block rounded-2xl border border-line bg-white p-4">
              <span className="flex justify-between gap-3">
                <span className="min-w-0 font-bold break-words">{t.org_name}</span>
                <span className={`shrink-0 text-sm font-medium ${t.closed ? "text-green-800" : "text-red-700"}`}>
                  {t.closed ? "انحلّت" : t.reply ? "مفتوحة، رديت" : "مفتوحة"}
                </span>
              </span>
              <span className="mt-1 line-clamp-3 break-words">{t.message}</span>
              <span className="mt-1 block text-sm text-muted">
                {TICKET_KINDS[t.kind]}، {formatTime(t.created_at, "Asia/Riyadh")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
