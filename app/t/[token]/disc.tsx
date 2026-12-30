const LIGHTS = 24;

/** قرص البيجر ورقم الطلب عليه. ringing: يهتز وتومض أنواره وتطلع حوله موجات. */
export function PagerDisc({ number, state }: { number: number; state: "waiting" | "ringing" | "still" }) {
  const digits = String(number).length;
  return (
    <div className="pager relative mx-auto mt-3 grid size-64 place-items-center" data-state={state}>
      <span aria-hidden className="pager-wave" />
      <span aria-hidden className="pager-wave [animation-delay:0.5s]" />
      <div className="pager-disc relative grid size-56 place-items-center rounded-full bg-ink shadow-[0_10px_0_#120c08,0_22px_28px_rgb(0_0_0/0.25)]">
        <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0">
          {Array.from({ length: LIGHTS }, (_, i) => (
            <circle key={i} cx="50" cy="8" r="2.6" transform={`rotate(${(360 / LIGHTS) * i} 50 50)`} className="pager-light" style={{ animationDelay: `${(i / LIGHTS) * 2.4 - 2.4}s` }} />
          ))}
        </svg>
        <p className={`grid size-36 place-items-center rounded-full bg-page font-bold text-ink ${digits > 3 ? "text-5xl" : digits > 2 ? "text-6xl" : "text-7xl"}`}>{number}</p>
      </div>
    </div>
  );
}
