/** يظهر فوراً عند الانتقال، لين توصل البيانات. */
export default function Loading() {
  return (
    <div role="status" className="animate-pulse motion-reduce:animate-none">
      <span className="sr-only">جارٍ التحميل</span>
      <div className="h-7 w-40 rounded-lg bg-line" />
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="h-16 rounded-2xl border border-line bg-white" />
        ))}
      </div>
    </div>
  );
}
