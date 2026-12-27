export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="grid size-14 place-items-center rounded-2xl bg-brand pb-2 text-3xl leading-none font-bold text-white"
        >
          ج
        </span>
        <div>
          <h1 className="text-2xl font-bold">كاشير جازة</h1>
          <p className="text-muted">لصالونات الحلاقة</p>
        </div>
      </div>
      <p className="rounded-2xl border border-line bg-white p-4 leading-7">
        نسخة قيد التطوير. تسجيل الدخول والبيع ما زالا تحت الإنشاء.
      </p>
    </main>
  );
}
