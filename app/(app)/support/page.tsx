import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { SUPPORT_WHATSAPP } from "@/lib/contact";
import { TICKET_KINDS, type Ticket } from "@/lib/hq";
import { formatTime } from "@/lib/sales";
import { createClient } from "@/lib/supabase";
import { whatsappLink } from "@/lib/whatsapp";
import { notReady } from "../accounts/data";
import { Select, TextArea } from "../manage/_ui/fields";
import { ActionForm } from "../manage/_ui/form";
import { openTicket } from "./actions";

export const metadata: Metadata = { title: "الدعم والمشاكل" };

export default async function SupportPage() {
  const db = await createClient();
  const [me, { data, error }] = await Promise.all([
    requireOwner(),
    db.from("support_tickets").select("*").order("created_at", { ascending: false }).limit(50).overrideTypes<Ticket[], { merge: false }>(),
  ]);
  if (error && !notReady(error)) throw new Error(`تعذر قراءة رسائل الدعم: ${error.message}`);
  return (
    <div className="mx-auto max-w-md">
      <a
        href={whatsappLink(`السلام عليكم، أحتاج مساعدة في كاشير جازة. المنشأة: ${me.org.name}`, SUPPORT_WHATSAPP)}
        target="_blank"
        rel="noopener noreferrer"
        className="mb-4 grid min-h-12 place-items-center rounded-xl border border-line bg-white font-bold text-action"
      >
        الدعم بالواتساب
      </a>
      {data && (
        <>
          <ActionForm key={data[0]?.id ?? "new"} title="عندك مشكلة أو سؤال؟" action={openTicket} back="/home" submit="إرسال">
            <input type="hidden" name="request" defaultValue={randomUUID()} />
            <Select label="النوع" name="kind" options={Object.entries(TICKET_KINDS)} />
            <TextArea label="اشرح لنا" name="message" maxLength={1000} hint="اكتب وش كنت تسوي ووش ظهر لك. الرد يوصلك هنا في نفس الصفحة." />
          </ActionForm>
          {data.length > 0 && (
            <section aria-labelledby="mine" className="mt-6">
              <h2 id="mine" className="font-bold">
                رسائلك
              </h2>
              <ul className="mt-2 grid gap-2">
                {data.map((t) => (
                  <li key={t.id} className="rounded-2xl border border-line bg-white p-4">
                    <p className="flex justify-between gap-3 text-sm text-muted">
                      <span>
                        {TICKET_KINDS[t.kind]}، {formatTime(t.created_at, me.org.timezone)}
                      </span>
                      <span className={`shrink-0 font-medium ${t.closed ? "text-green-800" : ""}`}>{t.closed ? "انحلّت" : t.reply ? "وصل الرد" : "وصلتنا"}</span>
                    </p>
                    <p className="mt-1 leading-7 break-words whitespace-pre-wrap">{t.message}</p>
                    {t.reply && (
                      <p className="mt-2 rounded-xl bg-page p-3 leading-7 break-words whitespace-pre-wrap">
                        <span className="block text-sm font-bold">رد الدعم</span>
                        {t.reply}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
