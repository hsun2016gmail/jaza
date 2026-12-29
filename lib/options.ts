import { parsePrice } from "./money.ts";

/** نوع (مثل كبير) أو إضافة (مثل حليب شوفان). السعر زيادة بالهللة فوق سعر المنتج. */
export type Choice = { name: string; price: number };
export type Priced = { photo?: string | null; id: string; name: string; price: number; category: string; sizes: Choice[]; extras: Choice[] };
/** سطر في الطلب. size فاضي إذا المنتج بدون أنواع. */
export type Line = { id: string; size: string; extras: string[]; qty: number };

export const lineKey = (l: Omit<Line, "qty">) => JSON.stringify([l.id, l.size, l.extras]);

/** سعر السطر من بيانات الصفحة. null إذا انحذف المنتج أو أحد اختياراته، فيطلع من الطلب. */
export function priceLine(line: Line, products: Priced[]): { line: Line; name: string; price: number } | null {
  const product = products.find((p) => p.id === line.id);
  if (!product) return null;
  const size = product.sizes.find((s) => s.name === line.size);
  if (!size && (line.size || product.sizes.length)) return null;
  const extras = line.extras.map((name) => product.extras.find((e) => e.name === name));
  if (extras.includes(undefined)) return null;
  const price = extras.reduce((sum, e) => sum + e!.price, product.price + (size?.price ?? 0));
  return { line, name: product.name, price };
}

/** من حقول النموذج. السطر الفاضي ينترك، والسعر الفاضي صفر. يرجع رسالة إذا فيه غلط. */
export function parseChoices(names: string[], prices: string[], max: number): Choice[] | string {
  const list: Choice[] = [];
  for (const [i, raw] of names.entries()) {
    const name = raw.trim();
    const text = (prices[i] ?? "").trim();
    if (!name && !text) continue;
    if (!name) return "اكتب الاسم جنب السعر";
    if (name.length > 40) return `«${name.slice(0, 20)}…» طويل، اختصره`;
    if (list.some((c) => c.name === name)) return `«${name}» مكرر`;
    const price = /^[0٠۰]*$/.test(text) ? 0 : parsePrice(text, 9_999_999);
    if (price === null) return `زيادة «${name}» غير صحيحة، اكتبها مثل 3`;
    list.push({ name, price });
  }
  return list.length > max ? `الحد ${max}` : list;
}
