"use client";

import { useState, useTransition } from "react";

/** زر ينفّذ عملية بضغطة وحدة، ويعرض الخطأ تحته. العملية ترجع رسالة الخطأ أو null. */
export function Act({ label, action, className = "bg-action font-bold text-white" }: { label: string; action: () => Promise<string | null>; className?: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setError(await action().catch(() => "ما انحفظ. تأكد من الإنترنت وحاول مرة ثانية")))}
        className={`min-h-11 rounded-xl px-4 disabled:opacity-60 ${className}`}
      >
        {pending ? "لحظة…" : label}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
