"use client";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 px-4">
      <h1 className="text-xl font-bold">تعذر تحميل الصفحة</h1>
      <p>تأكد من الإنترنت ثم حاول مرة ثانية.</p>
      <button onClick={() => retry()} className="min-h-11 rounded-xl bg-action px-4 font-bold text-white">
        حاول مرة ثانية
      </button>
    </main>
  );
}
