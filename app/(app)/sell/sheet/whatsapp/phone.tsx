"use client";

import { startTransition, useActionState } from "react";
import { linkPhone } from "./actions";

export function PhoneForm({ id, name, phone }: { id: string; name: string; phone: string }) {
  const [state, dispatch, pending] = useActionState(linkPhone.bind(null, id), { error: "" });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        if (!pending) startTransition(() => dispatch(form));
      }}
      className="mt-3"
    >
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 font-medium">
          {name}
          <input key={phone} name="phone" type="tel" dir="ltr" autoComplete="off" placeholder="05xxxxxxxx" defaultValue={phone && `+${phone}`} className="mt-1 block min-h-12 w-full rounded-xl border border-line px-3 text-base font-normal" />
        </label>
        <button disabled={pending} className="min-h-12 rounded-xl border border-action px-4 font-bold text-action disabled:opacity-60">
          {phone ? "تعديل" : "ربط"}
        </button>
      </div>
      <p role="alert" className="mt-1 font-medium text-red-700 empty:hidden">
        {state.error}
      </p>
    </form>
  );
}
