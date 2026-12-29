import { formatDay } from "./day";
import { formatPrice, latinDigits } from "./money";
import type { Words } from "./activity";
import type { Summary } from "./report";
import { PAYMENTS, type Payment } from "./sales";

/** يحوّل رقم الجوال لصيغة واتساب الدولية. يرجع null إذا كان غلط. */
export function whatsappNumber(input: string): string | null {
  const text = latinDigits(input).replace(/[\s\-()\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
  const saudi = text.match(/^(?:\+?966|00966)?0?(5\d{8})$/);
  if (saudi) return `966${saudi[1]}`;
  const other = text.match(/^(?:\+|00)([1-9]\d{7,14})$/);
  return other && !other[1].startsWith("966") ? other[1] : null;
}

export const whatsappLink = (text: string, number = "") => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

export function reportText(org: string, day: string, parts: { title: string; summary: Summary }[], words: Words): string {
  const blocks = parts.map(({ title, summary: s }) =>
    [
      `*${title}*`,
      `المبيعات: ${formatPrice(s.total)}`,
      `عدد العمليات: ${s.count}`,
      ...(Object.keys(PAYMENTS) as Payment[]).map((p) => `${PAYMENTS[p]}: ${formatPrice(s.payments[p])}`),
      ...(s.discount ? [`الخصومات: ${formatPrice(s.discount)}`] : []),
      ...(s.barbers.length ? [`${words.all}:`, ...s.barbers.map((b) => `- ${b.name}: ${formatPrice(b.total)} (${b.count})`)] : []),
      ...(s.voided.length ? [`ملغاة: ${s.voided.length}، بقيمة ${formatPrice(s.voidedTotal)}`] : []),
    ].join("\n"),
  );
  return [`${org}\nتقرير ${formatDay(day)}`, ...blocks].join("\n\n");
}
