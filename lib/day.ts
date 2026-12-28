/**
 * يوم العمل YYYY-MM-DD بتوقيت المنشأة وساعة بداية يومها.
 * نفس حساب private.business_day في قاعدة البيانات، وهو للعرض فقط: القرار النهائي هناك.
 */
export function businessDay(at: Date, timeZone: string, startHour: number): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
    })
      .formatToParts(at)
      .map((x) => [x.type, Number(x.value)]),
  );
  return new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour - startHour)).toISOString().slice(0, 10);
}

const asUtc = (day: string) => new Date(`${day}T00:00:00Z`);

/** يتحقق أنه تاريخ حقيقي، فيرفض مثلاً 2026-02-30 */
export function isDay(text: unknown): text is string {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = asUtc(text);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

export function addDays(day: string, days: number): string {
  const date = asUtc(day);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const formatDay = (day: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: "UTC", dateStyle: "full" }).format(asUtc(day));
