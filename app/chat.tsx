"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { TicketMessage } from "@/lib/hq";

/** محادثة التذكرة. رسائل القارئ من جهة، والطرف الثاني من الجهة الثانية. */
export function Chat({ messages, support, times }: { messages: TicketMessage[]; /** القارئ من فريق الدعم */ support: boolean; times: string[] }) {
  const router = useRouter();
  useEffect(() => {
    // يرجع للصفحة فيلقى الرد الجديد بدون تحديث
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);
  return (
    <ol aria-label="المحادثة" className="grid gap-3">
      {messages.map((m, i) => (
        <li
          key={m.id}
          className={`w-fit max-w-[88%] min-w-0 rounded-2xl border p-3 ${m.from_support === support ? "border-[#ecd3c2] bg-[#f6e4d8]" : "justify-self-end border-line bg-white"}`}
        >
          <p className="text-sm font-bold">{m.user_name}</p>
          {m.body && <p className="leading-7 break-words whitespace-pre-wrap">{m.body}</p>}
          {m.has_image && (
            <a href={`/support-image/${m.id}`} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/support-image/${m.id}`} alt={`صورة من ${m.user_name}`} loading="lazy" className="mt-2 max-h-72 min-h-16 rounded-xl border border-line" />
            </a>
          )}
          <p className="mt-1 text-xs text-muted">{times[i]}</p>
        </li>
      ))}
    </ol>
  );
}
