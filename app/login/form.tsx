"use client";

import { useActionState } from "react";
import { login } from "../actions";

const input =
  "mt-1 block min-h-12 w-full rounded-xl border border-line bg-white px-3 text-base text-start";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, { error: "", email: "" });
  return (
    <form action={action} className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-4">
      <label className="font-medium">
        البريد
        <input
          className={input}
          name="email"
          type="email"
          dir="ltr"
          autoComplete="username"
          defaultValue={state.email}
          required
        />
      </label>
      <label className="font-medium">
        كلمة المرور
        <input
          className={input}
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          required
        />
      </label>
      <p role="alert" className="font-medium text-red-700 empty:hidden">
        {state.error}
      </p>
      <button
        disabled={pending}
        className="min-h-12 rounded-xl bg-action font-bold text-white disabled:opacity-60"
      >
        {pending ? "جارٍ الدخول…" : "دخول"}
      </button>
    </form>
  );
}
