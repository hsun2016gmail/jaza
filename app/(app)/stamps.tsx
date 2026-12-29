/** أختام البطاقة: دوائر إلى 10، وبعدها شريط. */
export function Stamps({ stamps, every }: { stamps: number; every: number }) {
  const full = Math.min(stamps, every);
  return (
    <div className="flex items-center gap-3">
      {every <= 10 ? (
        <span aria-hidden className="flex flex-wrap gap-1.5">
          {Array.from({ length: every }, (_, i) => (
            <span
              key={i}
              className={`grid size-6 place-items-center rounded-full border-2 text-xs font-bold ${i < full ? "border-action bg-action text-white" : "border-line"}`}
            >
              {i < full && "✓"}
            </span>
          ))}
        </span>
      ) : (
        <span aria-hidden className="h-2 flex-1 rounded-full bg-[#f6e4d8]">
          <span className="block h-2 rounded-full bg-action" style={{ width: `${(full / every) * 100}%` }} />
        </span>
      )}
      <span className="shrink-0 font-bold">
        {stamps} من {every}
      </span>
    </div>
  );
}
