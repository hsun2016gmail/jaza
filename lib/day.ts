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
