"use client";

import { startTransition, useActionState, useState } from "react";
import { Field } from "../../_ui/fields";
import type { FormState } from "../../_ui/form";
import { fixAttendance } from "../actions";

/** تصحيح تسجيل يوم، أو إضافة ناقص إذا ما فيه row */
export function Fix({ user, label, row, day, max }: { user: string; label: string; row?: { id: string; in: string; out: string | null }; day?: string; max: string }) {
  const [open, setOpen] = useState(false);
  const [state, dispatch, pending] = useActionState(async (s: FormState, { form, remove }: { form: FormData; remove: boolean }) => {
    const result = await fixAttendance(user, row?.id ?? null, remove, s, form);
    if (!result.error) setOpen(false);
    return result;
  }, { error: "" });
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-xl px-2 text-sm font-medium text-action underline">
        {label}
      </button>
    );
  }
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const remove = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "remove";
        const form = new FormData(e.currentTarget);
        if (!pending) startTransition(() => dispatch({ form, remove }));
      }}
      className="mt-2 flex w-full flex-col gap-3 rounded-xl border border-line bg-page p-3"
    >
      {!row && <Field label="اليوم" name="day" type="date" max={max} defaultValue={day} />}
      <div className="grid grid-cols-2 gap-3">
        <Field label="الحضور" name="in" type="time" defaultValue={row?.in} />
        <Field label="الانصراف" name="out" type="time" defaultValue={row?.out ?? ""} />
      </div>
      <Field label="السبب" name="reason" maxLength={200} placeholder="مثل: نسي يسجّل" />
      <p role="alert" className="font-medium text-red-700 empty:hidden">
        {state.error}
      </p>
      <div className="flex flex-wrap gap-2">
        <button disabled={pending} className="min-h-12 flex-1 rounded-xl bg-action font-bold text-white disabled:opacity-60">
          {pending ? "لحظة…" : "حفظ التصحيح"}
        </button>
        {row && (
          <button disabled={pending} value="remove" className="min-h-12 rounded-xl border border-line bg-white px-3 font-medium text-red-700">
            احذف التسجيل
          </button>
        )}
        <button type="button" onClick={() => setOpen(false)} className="min-h-12 rounded-xl border border-line bg-white px-3 font-medium text-action">
          تراجع
        </button>
      </div>
    </form>
  );
}
