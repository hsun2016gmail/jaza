"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";

export type FormState = { error: string };
export type FormAction = (state: FormState, form: FormData) => Promise<FormState>;

export function ActionForm({
  title,
  action,
  back,
  submit = "حفظ",
  children,
}: {
  title: string;
  action: FormAction;
  back: string;
  submit?: string;
  children: React.ReactNode;
}) {
  const [state, dispatch, pending] = useActionState(action, { error: "" });
  return (
    <form
      noValidate
      // بدل action={dispatch}، لأن React يفرّغ الحقول بعده حتى لو فيه خطأ
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        if (!pending) startTransition(() => dispatch(form));
      }}
      className="mx-auto flex max-w-md flex-col gap-4 rounded-2xl border border-line bg-white p-4"
    >
      <h1 className="text-xl font-bold">{title}</h1>
      {children}
      <p role="alert" className="font-medium text-red-700 empty:hidden">
        {state.error}
      </p>
      <div className="flex gap-2">
        <button
          disabled={pending}
          className="min-h-12 flex-1 rounded-xl bg-action font-bold text-white disabled:opacity-60"
        >
          {pending ? "جارٍ الحفظ…" : submit}
        </button>
        <Link
          href={back}
          className="grid min-h-12 place-items-center rounded-xl border border-line px-5 font-medium text-action"
        >
          رجوع
        </Link>
      </div>
    </form>
  );
}
