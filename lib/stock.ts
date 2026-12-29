import { latinDigits } from "./money.ts";

export type Unit = "piece" | "g" | "ml";
/** الوحدة المحفوظة، والوحدة الكبيرة اللي تساوي ألفاً منها. */
export const UNITS: Record<Unit, { name: string; big?: string }> = {
  piece: { name: "حبة" },
  g: { name: "جرام", big: "كيلو" },
  ml: { name: "مل", big: "لتر" },
};
export const KINDS = {
  receive: "استلام",
  waste: "تالف أو استهلاك",
  count: "جرد",
  transfer: "نقل بين الفروع",
  sale: "بيع",
  void: "إلغاء بيع",
} as const;
export type Kind = keyof typeof KINDS;

export type StockItem = {
  id: string;
  name: string;
  unit: Unit;
  low_level: number;
  active: boolean;
  photo_id: string | null;
  /** فرع بدون سطر = ما انسجّلت له كمية بعد */
  levels: { branch_id: string; qty: number }[];
};

const number = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** 1500 جرام تصير "1.5 كيلو". السالب بإشارة قبل الرقم. */
export function formatQty(qty: number, unit: Unit) {
  const { name, big } = UNITS[unit];
  const n = Math.abs(qty);
  // التحويل فقط لو ما يضيّع كسوراً
  const text = big && n >= 1000 && n % 10 === 0 ? `${number(n / 1000)} ${big}` : `${number(n)} ${name}`;
  return qty < 0 ? `\u200e−${text}` : text;
}

/** يقبل الأرقام العربية وكسرين. scale = 1000 إذا الكتابة بالكيلو أو اللتر. */
export function parseQty(input: string, scale = 1): number | null {
  const s = latinDigits(input)
    .trim()
    .replace(/[,٬](?=(\d{3})+(?!\d))/g, "")
    .replace(/[٫,]/g, ".");
  if (!/^\d{1,8}(\.\d{1,3})?$/.test(s)) return null;
  const qty = Math.round(Number(s) * scale * 100) / 100;
  return Math.abs(qty - Number(s) * scale) < 1e-6 && qty <= 10_000_000 ? qty : null;
}

export const levelOf = (item: StockItem, branch: string) => item.levels.find((l) => l.branch_id === branch)?.qty ?? null;

/** قارب يخلص: وصل حد التنبيه أو صفر. فرع ما سجّل الصنف ما ننبهه. */
export const isLow = (item: StockItem, qty: number | null) => qty !== null && qty <= item.low_level;

export type Shortage = { item: StockItem; branch: { id: string; name: string }; qty: number };

export const shortages = (items: StockItem[], branches: { id: string; name: string }[]): Shortage[] =>
  branches.flatMap((branch) =>
    items.flatMap((item) => {
      const qty = levelOf(item, branch.id);
      return item.active && isLow(item, qty) ? [{ item, branch, qty: qty! }] : [];
    }),
  );

export function shortageText(org: string, list: Shortage[]) {
  const names = [...new Set(list.map((s) => s.branch.name))];
  return [
    `${org}\nالأصناف الناقصة`,
    ...names.map((name) =>
      [`*${name}*`, ...list.filter((s) => s.branch.name === name).map((s) => `- ${s.item.name}: باقي ${formatQty(s.qty, s.item.unit)}`)].join("\n"),
    ),
  ].join("\n\n");
}
