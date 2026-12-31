import { formatPrice, latinDigits, parsePrice } from "./money.ts";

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

export const SHEET_KINDS: [SheetPayment, string][] = [["card", "شبكة"], ["cash", "كاش"], ["transfer", "تحويل"]];
export type SheetLine = [SheetPayment, number];
export const sheetLines = (read: SheetRead): SheetLine[] => read.amounts.map((a) => [a.payment, Math.round(a.amount * 100)]);

/** مقارنة المبالغ بكشف الجهاز وبالمكتوب في الورقة. [مطابق، الكلام] */
export function sheetChecks(read: SheetRead, lines: SheetLine[]): [boolean, string][] {
  const sum = (list: SheetLine[]) => list.reduce((n, [, a]) => n + a, 0);
  const cards = lines.filter(([k]) => k === "card");
  const { terminal, written } = read;
  const checks: [boolean, string][] = [];
  if (terminal) {
    const total = Math.round(terminal.total * 100);
    const same = total === sum(cards) && terminal.count === cards.length;
    checks.push([same, `كشف الجهاز ${formatPrice(total)}، عمليات ${terminal.count}: ${same ? "مطابق للشبكة" : `والشبكة هنا ${formatPrice(sum(cards))}، عمليات ${cards.length}`}`]);
  }
  if (written !== null) {
    const total = Math.round(written * 100);
    const same = total === sum(lines);
    checks.push([same, `المكتوب في الورقة ${formatPrice(total)}: ${same ? "مطابق للإجمالي" : `والمجموع هنا ${formatPrice(sum(lines))}`}`]);
  }
  const unsure = read.amounts.filter((a) => !a.sure).map((a) => a.amount);
  if (unsure.length) checks.push([false, `ما تأكدنا من: ${unsure.join("، ")}`]);
  return checks;
}

/** «شبكة 230 ر.س، كاش 15 ر.س. الإجمالي 245 ر.س» */
export function sheetTotals(lines: SheetLine[]): string {
  const parts = SHEET_KINDS.flatMap(([k, name]) => {
    const list = lines.filter(([p]) => p === k);
    return list.length ? [`${name} ${formatPrice(list.reduce((n, [, a]) => n + a, 0))}`] : [];
  });
  return `${parts.join("، ")}. الإجمالي ${formatPrice(lines.reduce((n, [, a]) => n + a, 0))}`;
}

/** الأرقام المكتوبة في الحقول إلى سطور. النص = خطأ */
export function formLines(form: FormData): SheetLine[] | string {
  const lines: SheetLine[] = [];
  for (const [kind] of SHEET_KINDS) {
    const { amounts, bad } = parseAmounts(String(form.get(kind) ?? ""));
    if (bad) return `«${bad.slice(0, 20)}» مو مبلغ صحيح. اكتب أرقاماً وبينها مسافة`;
    lines.push(...amounts.map((a): SheetLine => [kind, a]));
  }
  if (!lines.length) return "اكتب مبلغاً واحداً على الأقل";
  return lines.length > 100 ? "الورقة فيها أكثر من 100 مبلغ. قسّمها على مرتين" : lines;
}
