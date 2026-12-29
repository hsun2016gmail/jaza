export type ReviewSale = {
  id: string;
  branch_id: string;
  receipt_no: number;
  barber_name: string | null;
  total: number;
  created_at: string;
  voided_at: string | null;
  voided_by_name: string | null;
  void_reason: string | null;
};
export type Void<S> = { kind: "void"; key: string; sale: S };
export type Gap = { kind: "gap"; key: string; from: string; to: string; minutes: number };

export const GAPS = [30, 60, 90, 120];
export const DEFAULT_GAP = 60;

/**
 * اللي يستاهل النظر في فرع واحد ويوم واحد: الملغاة، والفترات الطويلة بين عمليتين.
 * قبل أول عملية وبعد آخر عملية ما ينحسب، لأننا ما نعرف وقت الدوام.
 * العملية الملغاة تقطع الفترة، لأنها تدل أن فيه أحد على الكاشير.
 */
export function reviewItems<S extends ReviewSale>(sales: S[], gapMinutes: number): { voids: Void<S>[]; gaps: Gap[] } {
  const list = [...sales].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const voids = list.filter((s) => s.voided_at).map((sale): Void<S> => ({ kind: "void", key: `void:${sale.id}`, sale }));
  const gaps: Gap[] = [];
  for (let i = 1; i < list.length; i++) {
    const [from, to] = [list[i - 1], list[i]];
    const minutes = Math.floor((Date.parse(to.created_at) - Date.parse(from.created_at)) / 60_000);
    if (minutes >= gapMinutes) gaps.push({ kind: "gap", key: `gap:${from.id}`, from: from.created_at, to: to.created_at, minutes });
  }
  return { voids, gaps };
}

/** الوقت اللي يظهر على شاشة الكاميرا، بصيغة 24 ساعة مثل أغلب أجهزة التسجيل: 2026/01/15 18:00:23 */
export function cameraTime(iso: string, timeZone: string, offsetMinutes = 0) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    })
      .formatToParts(new Date(Date.parse(iso) + offsetMinutes * 60_000))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}/${p.month}/${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

export function duration(minutes: number) {
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return [h && `${h} س`, m && `${m} د`].filter(Boolean).join(" و") || "0 د";
}
