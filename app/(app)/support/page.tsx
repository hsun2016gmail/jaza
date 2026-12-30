import type { Metadata } from "next";
import Link from "next/link";
import { requireMe } from "@/lib/auth";
import { SUPPORT_WHATSAPP } from "@/lib/contact";
import { TICKET_KINDS, ticketStatus, type Ticket } from "@/lib/hq";
import { formatTime } from "@/lib/sales";
import { createClient } from "@/lib/supabase";
import { whatsappLink } from "@/lib/whatsapp";
import { notReady } from "../accounts/data";
import { Notice, NotReady } from "../accounts/_ui/parts";

export const metadata: Metadata = { title: "الدعم والمشاكل" };

export default async function SupportPage() {
  const db = await createClient();
  const [me, { data, error }, messages] = await Promise.all([
    requireMe(),
    db.from("support_tickets").select("*").order("closed").order("created_at", { ascending: false }).limit(50).overrideTypes<Ticket[], { merge: false }>(),
    db.from("support_messages").select("id").limit(1), // هل تشغّل ملف التذاكر؟
  ]);
  const ready = !messages.error;
  if (error && !notReady(error)) throw new Error(`تعذر قراءة تذاكر الدعم: ${error.message}`);
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-xl font-bold">الدعم والمشاكل</h1>
      <form action="/support/guide" className="mt-4 rounded-2xl border border-line bg-white p-4">
        <label htmlFor="q" className="font-bold">
          عندك سؤال؟ ابحث في الدليل
        </label>
        <div className="mt-2 flex gap-2">
          <input id="q" name="q" type="search" maxLength={200} placeholder="مثل: كيف ألغي عملية؟" className="min-h-12 w-full min-w-0 rounded-xl border border-line px-3 text-base" />
          <button className="min-h-12 shrink-0 rounded-xl bg-ink px-4 font-bold text-white">بحث</button>
        </div>
        <Link href="/support/guide" className="mt-1 inline-grid min-h-11 place-items-center font-medium text-action">
          كل الشروحات
        </Link>
      </form>
      {ready ? (
        <Link href="/support/new" className="mt-4 grid min-h-12 place-items-center rounded-xl bg-action font-bold text-white">
          افتح تذكرة
        </Link>
      ) : (
        <NotReady />
      )}
      <a
        href={whatsappLink(`السلام عليكم، أحتاج مساعدة في كاشير جازة. المنشأة: ${me.org.name}`, SUPPORT_WHATSAPP)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 grid min-h-12 place-items-center rounded-xl border border-line bg-white font-bold text-action"
      >
        الدعم بالواتساب
      </a>
      {ready && data?.length === 0 && <Notice>ما عندك تذاكر. إذا واجهتك مشكلة أو عندك سؤال، افتح تذكرة ونرد عليك هنا.</Notice>}
      {ready && !!data?.length && (
        <section aria-labelledby="mine" className="mt-6">
          <h2 id="mine" className="font-bold">
            {me.role === "owner" ? "تذاكر المنشأة" : "تذاكرك"}
          </h2>
          <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2">
            {data.map((t) => (
              <li key={t.id}>
                <Link href={`/support/${t.id}`} className="block rounded-2xl border border-line bg-white p-4">
                  <span className="flex justify-between gap-3">
                    <span className="font-bold">تذكرة {t.no}</span>
                    <span className={`shrink-0 text-sm font-medium ${t.closed ? "text-green-800" : t.answered ? "text-action" : "text-muted"}`}>{ticketStatus(t)}</span>
                  </span>
                  <span className="mt-1 line-clamp-2 break-words">{t.message}</span>
                  <span className="mt-1 block text-sm break-words text-muted">
                    {TICKET_KINDS[t.kind]} من {t.user_name}، {formatTime(t.created_at, me.org.timezone)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
