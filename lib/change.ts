/** مبالغ مقترحة للكاش بالهللة: أقرب ما يدفعه العميل بالفئات المتداولة. */
export function cashSuggestions(total: number): number[] {
  const up = [1000, 5000, 10_000, 20_000, 50_000].map((note) => Math.ceil(total / note) * note);
  return [...new Set(up)].filter((x) => x > total).sort((a, b) => a - b).slice(0, 4);
}
