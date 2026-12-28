"use client";

import { startTransition, useActionState, useState } from "react";
import { voidSale } from "./actions";

const COMMON = ["خطأ في الخدمة", "خطأ في طريقة الدفع", "العميل ألغى"];

export function VoidForm({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, dispatch, pending] = useActionState(
    async (previous: { error: string }, form: FormData) => {
      try {
        return await voidSale(id, previous, form);
      } catch (e) {
        if (e instanceof TypeError) return { error: "انقطع الاتصال. حاول مرة ثانية" };
        throw e; // التحويل بعد النجاح يمر من هنا
      }
    },
    { error: "" },
  );

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 min-h-12 w-full rounded-xl border border-line bg-white font-medium text-red-700 print:hidden"
      >
        إلغاء العملية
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
      className="mt-4 flex flex-col gap-3 rounded-2xl border border-red-700 bg-white p-4 print:hidden"
    >
      <h2 className="font-bold">إلغاء العملية</h2>
      <p className="text-sm leading-6 text-muted">
        الإلغاء نهائي. العملية تبقى محفوظة مع السبب واسمك، وما تنحسب في المبيعات.
      </p>
      <div className="flex flex-wrap gap-2">
        {COMMON.map((text) => (
          <button
            key={text}
            type="button"
            onClick={() => setReason(text)}
            className="min-h-11 rounded-xl border border-line px-3 text-sm font-medium"
          >
            {text}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="reason" className="font-medium">
          سبب الإلغاء
        </label>
        <textarea
          id="reason"
          name="reason"
          rows={2}
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 block w-full rounded-xl border border-line px-3 py-2 text-base"
        />
      </div>
      <p role="alert" className="font-medium text-red-700 empty:hidden">
        {state.error}
      </p>
      <div className="flex gap-2">
        <button disabled={pending} className="min-h-12 flex-1 rounded-xl bg-red-700 font-bold text-white disabled:opacity-60">
          {pending ? "جارٍ الإلغاء…" : "تأكيد الإلغاء"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-12 rounded-xl border border-line px-5 font-medium text-action"
        >
          تراجع
        </button>
      </div>
    </form>
  );
}
