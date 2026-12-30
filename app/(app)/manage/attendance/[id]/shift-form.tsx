"use client";

import { startTransition, useActionState } from "react";
import type { FormAction } from "../../_ui/form";

export function ShiftForm({ action, set, children }: { action: FormAction; set: boolean; children: React.ReactNode }) {
  const [state, dispatch, pending] = useActionState(action, { error: "" });
  return (
    <details open={!set} className="mt-3 rounded-2xl border border-line bg-white p-4">
      <summary className="min-h-8 cursor-pointer font-bold">{set ? "الدوام المحدد" : "حدد دوامه"}</summary>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          if (!pending) startTransition(() => dispatch(form));
        }}
        className="mt-3 flex flex-col gap-4"
      >
        {children}
        <p role="alert" className="font-medium text-red-700 empty:hidden">
          {state.error}
        </p>
        <button disabled={pending} className="min-h-12 rounded-xl bg-action font-bold text-white disabled:opacity-60">
          {pending ? "جارٍ الحفظ…" : "حفظ الدوام"}
        </button>
      </form>
    </details>
  );
}
