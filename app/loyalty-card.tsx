import { CARD_ACCENT, CARD_COLOR, textOn } from "@/lib/card-colors";
import { hasReward, nextReward, pointsText, rewardText, type Card } from "@/lib/loyalty";
import { formatPrice } from "@/lib/money";
import { ShopLogo } from "./shop-logo";

export type ShownCard = Omit<Card, "phone"> & { org: string; activity?: string | null; logo?: string | null; color?: string; accent?: string };

const STAMPS: Record<string, string> = {
  cafe: "M5 10h11v6a4 4 0 01-4 4H9a4 4 0 01-4-4zM16 11.5h1.5a2.5 2.5 0 010 5H16M8 4v2.5M10.5 4v2.5M13 4v2.5",
  barber: "M6 9a2.5 2.5 0 100-5 2.5 2.5 0 000 5M6 20a2.5 2.5 0 100-5 2.5 2.5 0 000 5M8 7.8L20 18M8 16.2L20 6",
};
const STAR = "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z";

/** شكل بطاقة العميل بألوان المحل وشعاره. children = رمز QR. */
export function LoyaltyCard({ card, children }: { card: ShownCard; children: React.ReactNode }) {
  const color = card.color || CARD_COLOR;
  const accent = card.accent || CARD_ACCENT;
  const text = textOn(color);
  const byPoints = card.points !== undefined;
  const stamps = !byPoints && card.every > 0;
  const ready = hasReward(card);
  const next = byPoints ? nextReward(card) : undefined;
  const done = Math.min(card.stamps, card.every);
  const columns = card.every > 5 && card.every <= 10 ? Math.ceil(card.every / 2) : Math.min(card.every, 5); // صفّان متوازنان
  return (
    <article className="overflow-hidden rounded-3xl shadow-xl" style={{ background: color, color: text }}>
      <header className="flex items-center gap-3 p-5">
        {card.logo && <ShopLogo id={card.logo} className="size-14 shrink-0 rounded-xl bg-white p-1" />}
        <h1 className="min-w-0 flex-1 text-lg font-bold break-words">{card.org}</h1>
        {stamps && (
          <p className="shrink-0 text-end text-sm">
            الأختام
            <span className="block text-xl font-bold">
              {done} من {card.every}
            </span>
          </p>
        )}
      </header>

      <div className="relative bg-[#f3efe7] px-5 pt-6 pb-10 text-ink">
        <svg aria-hidden viewBox="0 0 400 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-3/5 w-full">
          <path d="M0 42C60 36 110 44 160 32S250 8 300 22s70 10 100 2V100H0z" fill={accent} />
          <path d="M0 100C60 52 110 58 180 64s110 12 150-22 50-24 70-24V101H0z" fill={color} />
        </svg>
        <div className="relative">
          {stamps ? (
            <div aria-hidden className="mx-auto flex flex-wrap justify-center gap-3" style={{ maxWidth: columns * 60 - 12 }}>
              {Array.from({ length: card.every }, (_, i) => (
                <span
                  key={i}
                  className="grid size-12 place-items-center rounded-full border-2 border-white"
                  style={i < done ? { background: color, color: text } : { background: "#ffffffb3", color: "#8f867e" }}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-7">
                    <path d={STAMPS[card.activity ?? ""] ?? STAR} />
                  </svg>
                </span>
              ))}
            </div>
          ) : byPoints ? (
            <div className="pb-16 text-center">
              <p className="text-sm">رصيدك</p>
              <p className="text-4xl font-bold">{pointsText(card.points!)}</p>
            </div>
          ) : (
            <p className="pb-16 text-center">نظام الولاء متوقف حالياً في هذا المحل.</p>
          )}
        </div>
      </div>

      {(stamps || byPoints) && (
        <dl className="flex justify-between gap-4 p-5 pb-0">
          <div className="min-w-0">
            <dt className="text-sm">مرحباً</dt>
            <dd className="text-xl font-bold break-words">{card.name || "عميلنا"}</dd>
          </div>
          {stamps && (
            <div className="shrink-0 text-end">
              <dt className="text-sm">متبقي على هديتك</dt>
              <dd className="text-3xl font-bold">{card.every - done}</dd>
            </div>
          )}
          {next && (
            <div className="min-w-0 text-end">
              <dt className="text-sm break-words">متبقي على {next.name}</dt>
              <dd className="text-xl font-bold">{pointsText(next.points - card.points!)}</dd>
            </div>
          )}
        </dl>
      )}
      {stamps && <p className="px-5 pt-3">الهدية: {rewardText(card)}</p>}
      {ready && <p className="mx-5 mt-4 rounded-xl bg-green-800 p-3 text-center font-bold text-white">مبروك! مكافأتك جاهزة في زيارتك الجاية</p>}
      {byPoints && (
        <div className="px-5 pt-4">
          {card.rewards!.length > 0 && (
            <ul aria-label="المكافآت" className="grid gap-3">
              {card.rewards!.map((r) => (
                <li key={r.id}>
                  <span className="flex justify-between gap-3">
                    <span className="min-w-0 break-words">{r.name}</span>
                    <span className="shrink-0 font-bold">{r.points <= card.points! ? "✓ جاهزة لك" : pointsText(r.points)}</span>
                  </span>
                  <span aria-hidden className="mt-1 block h-2 overflow-hidden rounded-full" style={{ background: `${text}33` }}>
                    <span className="block h-2 rounded-full" style={{ background: text, width: `${Math.min(100, (card.points! / r.points) * 100)}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-sm">
            كل {formatPrice(card.per!)} عليها نقطة.
            {card.expires && ` ${pointsText(card.expiring!)} صالحة حتى ${card.expires.replaceAll("-", "/")}.`}
          </p>
        </div>
      )}
      <div className="p-5 text-center">
        {children}
        <p className="mt-3 text-sm">ورّ الرمز للكاشير وقت الدفع، أو أعطه رقم جوالك</p>
      </div>
    </article>
  );
}
