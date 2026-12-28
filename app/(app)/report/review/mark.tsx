"use client";

import { startTransition, useActionState } from "react";
import { markReviewed, unmark } from "./actions";

export function Mark({ itemKey, done, note }: { itemKey: string; done: boolean; note: string }) {
  const [state, dispatch, pending] = useActionState((done ? unmark : markReviewed).bind(null, itemKey), { error: "" });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        if (!pending) startTransition(() => dispatch(form));
      }}
      className="mt-3"
    >
      {done ? (
        <p className="flex items-center justify-between gap-3">
          <span className="min-w-0 break-words font-medium text-green-800">راجعتها{note && `: ${note}`}</span>
          <button disabled={pending} className="min-h-11 shrink-0 px-2 text-sm font-medium text-action underline disabled:opacity-60">
            تراجع
          </button>
        </p>
      ) : (
        <div className="flex gap-2">
          <input
            name="note"
            aria-label="ملاحظة"
            placeholder="ملاحظة (اختياري)"
            maxLength={300}
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-base"
          />
          <button disabled={pending} className="min-h-11 shrink-0 rounded-xl bg-action px-4 font-bold text-white disabled:opacity-60">
            راجعتها
          </button>
        </div>
      )}
      <p role="alert" className="mt-1 font-medium text-red-700 empty:hidden">
        {state.error}
      </p>
    </form>
  );
}
