"use client";

import { useState, useTransition } from "react";
import { forgetCustomer } from "../actions";

/** حذف بيانات العميل بخطوتين. */
export function Forget({ id, name }: { id: string; name: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (!asking)
    return (
      <button
        type="button"
        aria-label={`احذف بيانات ${name}`}
        onClick={() => setAsking(true)}
        className="mt-2 min-h-11 text-sm text-muted underline"
      >
        احذف بياناته
      </button>
    );
  return (
    <div className="mt-2 rounded-xl border border-red-700 p-3">
      <p>ينمسح اسمه وجواله وأختامه نهائياً، وتبقى مبيعاتك مثل ما هي.</p>
      <p role="alert" className="font-medium text-red-700 empty:hidden">
        {error}
      </p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(
                await forgetCustomer(id).then(
                  (r) => r.error,
                  () => "انقطع الاتصال. حاول مرة ثانية",
                ),
              );
            })
          }
          className="min-h-11 rounded-xl bg-red-700 px-4 font-bold text-white disabled:opacity-60"
        >
          {pending ? "جارٍ الحذف…" : "احذف نهائياً"}
        </button>
        <button type="button" onClick={() => setAsking(false)} className="min-h-11 px-4 font-medium text-action">
          تراجع
        </button>
      </div>
    </div>
  );
}
