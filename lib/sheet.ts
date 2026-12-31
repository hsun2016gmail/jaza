import { latinDigits, parsePrice } from "./money.ts";

export type SheetPayment = "card" | "cash" | "transfer";
/** قراءة الصورة، بالريال. */
export type SheetRead = {
  amounts: { amount: number; payment: SheetPayment; sure: boolean }[];
  /** الإجمالي المكتوب بخط اليد */
  written: number | null;
  /** إجمالي مدى في كشف جهاز الشبكة إذا ظاهر في الصورة */
  terminal: { total: number; count: number } | null;
};

/** "10 15، ١٢٫٥" إلى هللات. bad = أول كلمة مو مبلغ. الفاصلة الإنجليزية تفصل بين مبلغين، والعشري بالنقطة. */
export function parseAmounts(text: string): { amounts: number[]; bad: string | null } {
  const amounts: number[] = [];
  for (const word of latinDigits(text).split(/[\s,،+]+/).filter(Boolean)) {
    const value = parsePrice(word, 9_999_999);
    if (value === null) return { amounts, bad: word };
    amounts.push(value);
  }
  return { amounts, bad: null };
}

const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** يتأكد من رد الذكاء قبل ما نعرضه. null = ما ينفع. */
export function checkRead(data: unknown): SheetRead | null {
  const { amounts, written_total, terminal } = (data ?? {}) as Record<string, unknown>;
  if (!Array.isArray(amounts)) return null;
  const list = amounts.filter((a) => a && number(a.amount) && a.amount > 0 && a.amount < 100_000 && ["card", "cash", "transfer"].includes(a.payment));
  if (!list.length || list.length > 100) return null;
  const t = terminal as { total?: unknown; count?: unknown } | null;
  return {
    amounts: list.map((a) => ({ amount: Math.round(a.amount * 100) / 100, payment: a.payment, sure: a.sure === true && list.length === amounts.length })),
    written: number(written_total) ? written_total : null,
    terminal: t && number(t.total) && number(t.count) ? { total: t.total, count: t.count } : null,
  };
}
