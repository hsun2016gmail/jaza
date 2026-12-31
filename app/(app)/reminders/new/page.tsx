import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { businessDay } from "@/lib/day";
import { Field, Select } from "../../manage/_ui/fields";
import { ActionForm } from "../../manage/_ui/form";
import { addReminder } from "../actions";
import { REPEATS } from "../data";

export const metadata: Metadata = { title: "تذكير جديد" };

export default async function NewReminder() {
  const me = await requireOwner();
  const today = businessDay(new Date(), me.org.timezone, 0); // تاريخ التقويم، مو يوم العمل
  return (
    <ActionForm title="تذكير جديد" action={addReminder} back="/reminders">
      <input type="hidden" name="request" value={randomUUID()} />
      <Field label="ذكّرني بـ" name="text" maxLength={200} hint="مثل: ادفع إيجار الفرع." />
      <Field label="اليوم" name="day" type="date" min={today} defaultValue={today} />
      <Field label="الوقت" name="time" type="time" />
      <Select label="التكرار" name="repeat" options={Object.entries(REPEATS)} />
    </ActionForm>
  );
}
