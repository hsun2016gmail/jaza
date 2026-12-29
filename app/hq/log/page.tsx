import type { Metadata } from "next";
import { Notice, NotReady } from "@/app/(app)/accounts/_ui/parts";
import { requireHq } from "@/lib/auth";
import { formatTime } from "@/lib/sales";
import { getHq } from "../data";

export const metadata: Metadata = { title: "سجل العمليات" };

export default async function Log() {
  await requireHq("owner");
  const { ready, log } = await getHq();
  if (!ready) return <NotReady />;
  return (
    <>
      <h1 className="text-xl font-bold">سجل العمليات</h1>
      <p className="mt-1 text-muted">من سوّى وش، ومتى. آخر 200 عملية، وما أحد يقدر يعدّلها من التطبيق.</p>
      {log.length === 0 && <Notice>ما فيه عمليات بعد.</Notice>}
      <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-white px-4 empty:hidden">
        {log.map((l) => (
          <li key={l.id} className="py-3">
            <p className="break-words">
              <span className="font-bold">{l.subject}</span>: {l.action}
            </p>
            <p className="text-sm text-muted">
              {l.user_name}، {formatTime(l.at, "Asia/Riyadh")}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
