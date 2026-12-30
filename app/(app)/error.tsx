"use client";

import Link from "next/link";
import { useEffect } from "react";
import { sendError } from "./watch-errors";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    if (!error.digest) sendError(error); // اللي معه رقم سجّله الخادم
  }, [error]);
  return (
    <div className="mx-auto grid max-w-md gap-3 py-6">
      <h1 className="text-xl font-bold">تعذر تحميل الصفحة</h1>
      <p>تأكد من الإنترنت ثم حاول مرة ثانية. إذا تكررت افتح تذكرة، وتفاصيل الخطأ توصلنا معها.</p>
      <button onClick={() => retry()} className="min-h-12 rounded-xl bg-action px-4 font-bold text-white">
        حاول مرة ثانية
      </button>
      <Link href="/support/new" className="grid min-h-12 place-items-center rounded-xl border border-line bg-white font-bold text-action">
        افتح تذكرة
      </Link>
    </div>
  );
}
