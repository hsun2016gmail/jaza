import type { Metadata } from "next";
import Link from "next/link";
import { Notice, NotReady } from "@/app/(app)/accounts/_ui/parts";
import { getHq } from "@/app/hq/data";
import { requireHq } from "@/lib/auth";
import { RATINGS, TICKET_KINDS } from "@/lib/hq";
import { formatTime } from "@/lib/sales";
import { TicketBadge } from "./badge";

export const metadata: Metadata = { title: "مشاكل المشتركين" };

export default async function Issues({ searchParams }: PageProps<"/hq/issues">) {
  const [, { ready, tickets }, { show }] = await Promise.all([requireHq("support"), getHq(), searchParams]);
  if (!ready) return <NotReady />;
  const groups = [
    { key: "open", name: "مفتوحة", list: tickets.filter((t) => !t.closed) },
    { key: "free", name: "بدون مسؤول", list: tickets.filter((t) => !t.closed && !t.assignee) },
    { key: "closed", name: "انحلّت", list: tickets.filter((t) => t.closed) },
  ];
  const now = groups.find((g) => g.key === show) ?? groups[0];
  return (
    <>
      <h1 className="text-xl font-bold">مشاكل المشتركين</h1>
      <nav aria-label="تصفية التذاكر" className="mt-3 flex flex-wrap gap-2">
        {groups.map((g) => (
          <Link
            key={g.key}
            href={`/hq/issues?show=${g.key}`}
            aria-current={g === now ? "page" : undefined}
            className="grid min-h-11 place-items-center rounded-xl border border-line bg-white px-4 font-medium aria-[current]:border-action aria-[current]:bg-action aria-[current]:text-white"
          >
            {g.name} ({g.list.length})
          </Link>
        ))}
      </nav>
      {now.list.length === 0 && (
        <Notice>{tickets.length ? "ما فيه تذاكر هنا." : "ما وصلك شي بعد. المشترك يفتح تذكرة من «الدعم والمشاكل»، وتظهر لك هنا."}</Notice>
      )}
      <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-2 sm:grid-cols-2">
        {now.list.map((t) => (
          <li key={t.id}>
            <Link href={`/hq/issues/${t.id}`} prefetch={false} className="block rounded-2xl border border-line bg-white p-4">
              <span className="flex justify-between gap-3">
                <span className="min-w-0 font-bold break-words">{t.org_name}</span>
                <TicketBadge ticket={t} />
              </span>
              <span className="mt-1 line-clamp-3 break-words">{t.message}</span>
              <span className="mt-1 block text-sm break-words text-muted">
                {t.no && `${t.no}، `}
                {TICKET_KINDS[t.kind]}، {formatTime(t.created_at, "Asia/Riyadh")}
                {t.assignee_name && `، المسؤول ${t.assignee_name}`}
                {t.rating && `، التقييم ${RATINGS.find(([n]) => +n === t.rating)?.[1]}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
