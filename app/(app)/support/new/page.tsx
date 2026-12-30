import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { requireMe } from "@/lib/auth";
import { TICKET_KINDS } from "@/lib/hq";
import { Select, TextArea } from "../../manage/_ui/fields";
import { ActionForm } from "../../manage/_ui/form";
import { ImageInput } from "../../manage/_ui/image-input";
import { openTicket } from "../actions";

export const metadata: Metadata = { title: "تذكرة جديدة" };

export default async function NewTicket() {
  await requireMe();
  return (
    <ActionForm title="تذكرة جديدة" action={openTicket} back="/support" submit="إرسال">
      <input type="hidden" name="request" defaultValue={randomUUID()} />
      <Select label="النوع" name="kind" options={Object.entries(TICKET_KINDS)} />
      <TextArea label="اشرح لنا" name="message" maxLength={1000} hint="اكتب وش كنت تسوي ووش ظهر لك." />
      <label className="flex min-h-11 items-start gap-3 font-medium">
        <input type="checkbox" name="stopped" className="mt-1 size-5 accent-action" />
        <span>
          البيع متوقف عندي الآن
          <span className="block text-sm font-normal text-muted">تصير مشكلتك حرجة وتطلع أول القائمة عندنا.</span>
        </span>
      </label>
      <ImageInput name="image" what="الصورة" current={null} screenshot />
      <p className="text-sm text-muted">غطِّ أرقام عملائك إذا كانت ظاهرة في الصورة.</p>
    </ActionForm>
  );
}
