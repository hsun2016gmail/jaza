/** الأرقام العربية والفارسية إلى 0-9 */
export const latinDigits = (s: string) =>
  s.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));

/** "12.5" أو "١٢٫٥" إلى 1250 هللة. يرجع null إذا النص ليس مبلغاً صحيحاً بين هللة و100,000 ريال. */
export function parsePrice(text: string, max = 10_000_000): number | null {
  const s = latinDigits(text)
    .trim()
    .replace(/[,٬](?=(\d{3})+(?!\d))/g, "")
    .replace(/[٫,]/g, ".");
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(s)) return null;
  const halalas = Math.round(Number(s) * 100);
  return halalas >= 1 && halalas <= max ? halalas : null;
}

export const formatPrice = (halalas: number) =>
  `${(halalas / 100).toLocaleString("en-US", {
    minimumFractionDigits: halalas % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  })} ر.س`;
