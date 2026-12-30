import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Chat } from "@/app/chat";
import { requireMe } from "@/lib/auth";
import { RATINGS, TICKET_KINDS, ticketStatus, type Ticket, type TicketMessage } from "@/lib/hq";
import { formatTime } from "@/lib/sales";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import { Field, Select, TextArea } from "../../manage/_ui/fields";
import { ActionForm } from "../../manage/_ui/form";
import { ImageInput } from "../../manage/_ui/image-input";
import { rateTicket, replyTicket } from "../actions";

export const metadata: Metadata = { title: "تذكرة الدعم" };

export default async function TicketPage({ params }: PageProps<"/support/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const db = await createClient();
  const [me, ticket, { data: messages, error }] = await Promise.all([
    requireMe(),
    db.from("support_tickets").select("*").eq("id", id).maybeSingle<Ticket>(),
    db
      .from("support_messages")
      .select("id, from_support, user_name, body, has_image, created_at")
      .eq("ticket_id", id)
      .order("created_at")
      .overrideTypes<TicketMessage[], { merge: false }>(),
  ]);
  if (ticket.error || error) throw new Error(`تعذر قراءة التذكرة: ${(ticket.error ?? error)!.message}`);
  const t = ticket.data;
  if (!t) notFound();
  return (
    <div className="mx-auto grid max-w-md grid-cols-[minmax(0,1fr)] gap-4">
      <header>
        <Link href="/support" className="inline-grid min-h-11 place-items-center font-medium text-action">
          كل التذاكر
        </Link>
        <h1 className="flex justify-between gap-3 text-xl font-bold">
          تذكرة {t.no}
          <span className={`text-base font-medium ${t.closed ? "text-green-800" : "text-action"}`}>{ticketStatus(t)}</span>
        </h1>
        <p className="text-sm text-muted">{TICKET_KINDS[t.kind]}</p>
      </header>
      <Chat messages={messages} support={false} times={messages.map((m) => formatTime(m.created_at, me.org.timezone))} />
      {t.rating && (
        <p role="status" className="rounded-2xl border border-line bg-white p-4">
          تقييمك: {RATINGS.find(([n]) => +n === t.rating)?.[1]}. شكراً لك.
        </p>
      )}
      {!t.rating && (t.answered || t.closed) && (
        <div>
        <ActionForm title={t.closed ? "كيف كان الحل؟" : "انحلّت مشكلتك؟"} action={rateTicket.bind(null, t.id)} back="/support" submit="انحلّت، أرسل التقييم">
          <Select label="تقييمك" name="rating" defaultValue="" options={[["", "اختر"], ...RATINGS]} />
          <Field label="ملاحظة (اختياري)" name="note" maxLength={300} />
        </ActionForm>
        </div>
      )}
      {/* بعد الإرسال تفضى الخانات، ورد الدعم الجديد ما يمسح اللي تكتبه */}
      <div>
      <ActionForm
        key={messages.filter((m) => !m.from_support).length}
        title={t.closed ? "رجعت المشكلة؟" : "أضف رسالة"}
        action={replyTicket.bind(null, t.id)}
        back="/support"
        submit="إرسال"
      >
        <input type="hidden" name="request" defaultValue={randomUUID()} />
        <TextArea label="رسالتك" name="message" maxLength={1000} hint={t.closed ? "رسالتك تفتح التذكرة من جديد." : undefined} />
        <ImageInput name="image" what="الصورة" current={null} screenshot />
      </ActionForm>
      </div>
    </div>
  );
}
