import { notFound } from "next/navigation";
import { TICKET_KINDS } from "@/lib/hq";
import { formatTime } from "@/lib/sales";
import { whatsappLink } from "@/lib/whatsapp";
import { TextArea } from "@/app/(app)/manage/_ui/fields";
import { ActionForm } from "@/app/(app)/manage/_ui/form";
import { answerTicket } from "@/app/hq/actions";
import { requireHq } from "@/lib/auth";
import { getHq } from "@/app/hq/data";

export default async function Issue({ params }: PageProps<"/hq/issues/[id]">) {
  await requireHq("support");
  const [{ id }, { tickets, subscribers }] = await Promise.all([params, getHq()]);
  const t = tickets.find((x) => x.id === id);
  if (!t) notFound();
  const phone = subscribers.find((s) => s.id === t.org_id)?.phone;
  return (
    <ActionForm title={t.org_name} action={answerTicket.bind(null, t.id)} back="/hq/issues">
      <p className="text-sm text-muted">
        {TICKET_KINDS[t.kind]} من {t.user_name}، {formatTime(t.created_at, "Asia/Riyadh")}
      </p>
      <p className="leading-7 break-words whitespace-pre-wrap">{t.message}</p>
      {phone && (
        <a
          href={whatsappLink(`السلام عليكم ${t.user_name}، معك كاشير جازة بخصوص رسالتك: «${t.message.slice(0, 120)}»`, phone)}
          target="_blank"
          rel="noopener noreferrer"
          className="grid min-h-11 place-items-center rounded-xl border border-line font-medium text-action"
        >
          كلّمه بالواتساب
        </a>
      )}
      <TextArea label="ردك" name="reply" maxLength={1000} defaultValue={t.reply} hint="يظهر للمشترك في صفحة الدعم عنده." />
      <label className="flex min-h-11 items-center gap-3 font-medium">
        <input type="checkbox" name="closed" defaultChecked={t.closed} className="size-5 accent-action" />
        انحلّت المشكلة
      </label>
    </ActionForm>
  );
}
