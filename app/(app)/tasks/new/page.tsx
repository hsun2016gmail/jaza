import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { businessDay } from "@/lib/day";
import { Field, Select, TextArea } from "../../manage/_ui/fields";
import { ActionForm } from "../../manage/_ui/form";
import { getBranches, getCashiers } from "../../manage/data";
import { addTask } from "../actions";

export const metadata: Metadata = { title: "مهمة جديدة" };

export default async function NewTask() {
  const [me, branches, team] = await Promise.all([requireOwner(), getBranches(), getCashiers()]);
  const active = branches.filter((b) => b.active);
  return (
    <ActionForm title="مهمة جديدة" action={addTask} back="/tasks">
      <input type="hidden" name="request" value={randomUUID()} />
      <Field label="المهمة" name="title" maxLength={120} hint="مثل: نظّف مكينة القهوة." />
      <TextArea label="التفاصيل (اختياري)" name="details" rows={3} maxLength={1000} />
      <Select
        label="لمين"
        name="who"
        hint="الموظف اللي له حساب دخول يشوفها في صفحة المهام."
        options={[
          ["all:", "كل الموظفين"],
          ...(active.length > 1 ? active.map((b) => [`branch:${b.id}`, `فريق ${b.name}`] as const) : []),
          ...team.filter((c) => c.active).map((c) => [`user:${c.id}`, `${c.name}، ${c.branch.name}`] as const),
        ]}
      />
      <Field label="آخر موعد (اختياري)" name="due" type="date" min={businessDay(new Date(), me.org.timezone, me.org.day_start_hour)} />
    </ActionForm>
  );
}
