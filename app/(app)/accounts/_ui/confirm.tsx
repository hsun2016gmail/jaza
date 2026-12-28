"use client";

import { startTransition, useActionState, useState } from "react";
import type { FormAction } from "../../manage/_ui/form";

/** زر يطلب تأكيداً قبل التنفيذ، ومعه سبب مكتوب عند الإلغاء. */
export function Confirm({
  label,
  text,
  submit,
  action,
  reason = false,
}: {
  label: string;
  text: string;
  submit: string;
  action: FormAction;
  reason?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, dispatch, pending] = useActionState(action, { error: "" });
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          reason
            ? "min-h-11 rounded-xl px-2 text-sm font-medium text-red-700 underline"
            : "min-h-12 w-full rounded-xl bg-action px-4 font-bold text-white"
        }
      >
        {label}
      </button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        if (!pending) startTransition(() => dispatch(form));
      }}
      className="flex w-full flex-col gap-3 rounded-xl border border-line bg-page p-3"
    >
      <p className="leading-7">{text}</p>
      {reason && (
        <label className="font-medium">
          السبب
          <input
            name="reason"
            maxLength={300}
            autoComplete="off"
            className="mt-1 block min-h-12 w-full rounded-xl border border-line bg-white px-3 text-base font-normal"
          />
        </label>
      )}
      <p role="alert" className="font-medium text-red-700 empty:hidden">
        {state.error}
      </p>
      <div className="flex gap-2">
        <button
          disabled={pending}
          className={`min-h-12 flex-1 rounded-xl font-bold text-white disabled:opacity-60 ${reason ? "bg-red-700" : "bg-action"}`}
        >
          {pending ? "لحظة…" : submit}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="min-h-12 rounded-xl border border-line bg-white px-5 font-medium text-action">
          تراجع
        </button>
      </div>
    </form>
  );
}
