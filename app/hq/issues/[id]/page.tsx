import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { notReady } from "@/app/(app)/accounts/data";
import { NotReady } from "@/app/(app)/accounts/_ui/parts";
import { Select, TextArea } from "@/app/(app)/manage/_ui/fields";
import { ActionForm } from "@/app/(app)/manage/_ui/form";
import { ImageInput } from "@/app/(app)/manage/_ui/image-input";
import { Chat } from "@/app/chat";
import { saveTicket } from "@/app/hq/actions";
import { getHq } from "@/app/hq/data";
import { requireHq } from "@/lib/auth";
import { PRIORITIES, RATINGS, TICKET_KINDS, type Ticket, type TicketMessage } from "@/lib/hq";
import type { AppError } from "@/lib/errors";
import { formatTime } from "@/lib/sales";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import { whatsappLink } from "@/lib/whatsapp";
import { TicketBadge } from "../badge";
import { Errors } from "./errors";

export const metadata: Metadata = { title: "تذكرة مشترك" };

type Detail = { me: string; ticket: Ticket; team: { id: string; name: string }[]; messages: TicketMessage[] };

export default async function Issue({ params }: PageProps<"/hq/issues/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const db = await createClient();
  const [, { subscribers }, { data, error }, errors] = await Promise.all([
    requireHq("support"),
    getHq(),
    db.rpc("hq_ticket", { p_id: id }),
    db.rpc("hq_ticket_errors", { p_id: id }), // خطأ فيها ما يمنع الرد على التذكرة
  ]);
  if (notReady(error)) return <NotReady />;
  if (error) throw new Error(`تعذر قراءة التذكرة: ${error.message}`);
  if (!data) notFound();
  const { me, ticket: t, team, messages } = data as Detail;
  const phone = subscribers.find((s) => s.id === t.org_id)?.phone;
  // المسؤول اللي توقف حسابه يبقى ظاهراً لين يتغيّر
  const people = t.assignee && !team.some((p) => p.id === t.assignee) ? [...team, { id: t.assignee, name: `${t.assignee_name} (موقوف)` }] : team;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section aria-labelledby="ticket" className="grid min-w-0 gap-4">
        <header>
          <Link href="/hq/issues" className="inline-grid min-h-11 place-items-center font-medium text-action">
            كل التذاكر
          </Link>
          <div className="flex items-baseline justify-between gap-3">
            <h1 id="ticket" className="min-w-0 text-xl font-bold break-words">
              تذكرة {t.no}: {t.org_name}
            </h1>
            <TicketBadge ticket={t} />
          </div>
          <p className="text-sm break-words text-muted">
            {TICKET_KINDS[t.kind]} من {t.user_name}، {formatTime(t.created_at, "Asia/Riyadh")}
          </p>
          {t.rating && (
            <p className="mt-2 break-words">
              التقييم: <b>{RATINGS.find(([n]) => +n === t.rating)?.[1]}</b>
              {t.rating_note && ` («${t.rating_note}»)`}
            </p>
          )}
        </header>
        <Chat messages={messages} support times={messages.map((m) => formatTime(m.created_at, "Asia/Riyadh"))} />
      </section>
      <div className="min-w-0">
        {/* بعد الحفظ تفضى خانة الرد، ورسالة المشترك الجديدة ما تمسح اللي تكتبه */}
        <ActionForm
          key={`${messages.filter((m) => m.from_support).length}-${t.priority}-${t.assignee}-${t.closed}`}
          title="الرد والمتابعة"
          action={saveTicket.bind(null, t.id)}
          back="/hq/issues"
        >
          <input type="hidden" name="request" defaultValue={randomUUID()} />
          <TextArea label="ردك" name="reply" maxLength={1000} hint="يظهر للمشترك باسم «دعم جازة». اتركه فارغاً إذا ما تبغى ترد الآن." />
          <ImageInput name="image" what="الصورة" current={null} screenshot />
          <Select label="الأولوية" name="priority" defaultValue={t.priority} options={Object.entries(PRIORITIES)} />
          <Select
            label="المسؤول"
            name="assignee"
            defaultValue={t.assignee ?? ""}
            options={[["", "بدون مسؤول"], ...people.map((p) => [p.id, p.id === me ? `${p.name} (أنت)` : p.name] as const)]}
          />
          <label className="flex min-h-11 items-center gap-3 font-medium">
            <input type="checkbox" name="closed" defaultChecked={t.closed} className="size-5 accent-action" />
            انحلّت المشكلة
          </label>
          {phone && (
            <a
              href={whatsappLink(`السلام عليكم، معك دعم كاشير جازة بخصوص تذكرتك رقم ${t.no}. تلقى ردنا في «الدعم والمشاكل».`, phone)}
              target="_blank"
              rel="noopener noreferrer"
              className="grid min-h-11 place-items-center rounded-xl border border-line font-medium text-action"
            >
              نبّه المالك بالواتساب
            </a>
          )}
        </ActionForm>
        {!errors.error && (
          <div className="mt-4">
            <Errors errors={errors.data as AppError[]} opened={t.created_at} />
          </div>
        )}
      </div>
    </div>
  );
}
