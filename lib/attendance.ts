import { addDays } from "./day.ts";

export type Shift = { from: string; starts: string | null; ends: string | null; off: number[] };
export type Edit = { by: string; reason: string; old_in: string | null; old_out: string | null };
/** من وين ضغط. المكان يختفي بعد 90 يوماً وتبقى المسافة */
export type Spot = { distance: number; lat: number | null; lng: number | null };
export type Refused = { id: number; day: string; time: string; entering: boolean; distance: number };
/** خروج مؤقت خلال الدوام */
export type Break = { id: number; out: string; back: string | null; minutes: number | null; distance: number | null };
export type Row = { /** ناقصة قبل ملف الخروج المؤقت */ breaks?: Break[]; /** الاثنان ناقصان قبل ملف المكان، وفاضيان إذا سجّله المالك */ in_at?: Spot | null; out_at?: Spot | null; id: string; day: string; in: string; out: string | null; here: boolean; minutes: number | null; late: number | null; edits: Edit[] | null };
export type Employee = { id: string; name: string; active: boolean; branch: string; place: boolean; /** ناقصة قبل ملف المكان */ refused?: Refused[]; shifts: Shift[]; rows: Row[] };
export type MyDay = {
  place: boolean;
  in: string | null;
  /** وقت خروجه المؤقت إذا ما رجع. ناقص قبل ملف الخروج المؤقت */
  away?: string | null;
  shift: { starts: string; ends: string; off: number[] } | null;
  today: { id: string; in: string; out: string | null; breaks?: Break[] }[];
};

export const WEEK = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
/** تأخير خمس دقائق أو أقل ما ينحسب */
export const GRACE = 5;

export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
export const shiftOn = (shifts: Shift[], day: string) => {
  const s = shifts.findLast((x) => x.from <= day);
  return s?.starts ? s : null;
};

export type Day = { day: string; rows: Row[]; late: number; state: "present" | "absent" | "off" | "none" };

/** أيام الشهر الأحدث أولاً. اليوم الحالي ما ينحسب غياباً لأنه ما انتهى. */
export function daysOf(e: Employee, month: string, today: string): Day[] {
  const days: Day[] = [];
  const last = e.rows.at(-1)?.day ?? "";
  for (let day = `${month}-01`; day.startsWith(month) && (day <= today || day <= last); day = addDays(day, 1)) {
    const rows = e.rows.filter((r) => r.day === day);
    const shift = shiftOn(e.shifts, day);
    const late = rows[0]?.late ?? 0;
    days.push({
      day,
      rows,
      late: late > GRACE ? late : 0,
      // الحساب الموقوف ما نعرف متى توقف، فما نحسب عليه غياباً بعد آخر حضور
      state: rows.length ? "present" : !shift ? "none" : shift.off.includes(weekday(day)) ? "off" : day < today && (e.active || day < last) ? "absent" : "none",
    });
  }
  return days.reverse();
}

export function totalsOf(days: Day[]) {
  const rows = days.flatMap((d) => d.rows);
  return {
    present: days.filter((d) => d.state === "present").length,
    absent: days.filter((d) => d.state === "absent").length,
    lateDays: days.filter((d) => d.late).length,
    late: days.reduce((n, d) => n + d.late, 0),
    minutes: rows.reduce((n, r) => n + (r.minutes ?? 0), 0),
    /** دقائق خارج المحل خلال الدوام، وما ننقصها من الساعات */
    away: rows.reduce((n, r) => n + (r.breaks ?? []).reduce((m, b) => m + (b.minutes ?? 0), 0), 0),
    /** نسي يسجّل انصرافه، فساعاته ناقصة */
    forgot: rows.filter((r) => !r.out && !r.here).length,
  };
}

/** 21:05 إلى 9:05 م */
export function clock(time: string) {
  const [h, m] = time.split(":");
  return `${Number(h) % 12 || 12}:${m}\u00a0${Number(h) < 12 ? "ص" : "م"}`;
}
export function duration(minutes: number) {
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return [h && `${h}\u00a0س`, (m || !h) && `${m}\u00a0د`].filter(Boolean).join("\u00a0و");
}
export const shiftText = (s: { starts: string | null; ends: string | null; off: number[] }) =>
  `${clock(s.starts!)} إلى ${clock(s.ends!)}${s.off.length ? `، الراحة: ${s.off.map((d) => WEEK[d]).join(" و")}` : ""}`;

export const far = (meters: number) => (meters >= 1000 ? `${(meters / 1000).toFixed(1)}\u00a0كم` : `${meters}\u00a0متر`);

/** رد قاعدة البيانات على زر الحضور */
export function problemText(problem: string | undefined, distance?: number) {
  switch (problem) {
    case undefined:
      return "";
    case "far":
      return `أنت بعيد عن الفرع ${far(distance!)}. سجّل لما توصل.`;
    case "weak":
      return "موقعك غير دقيق. فعّل «الموقع الدقيق» لهذا التطبيق من إعدادات الجوال، أو اقترب من الباب وجرّب مرة ثانية.";
    case "no_place":
      return "المالك ما حدد موقع الفرع للحين.";
    case "closed":
      return "دوامك مو مفتوح. سجّل حضورك أول.";
    case "not_in":
      return "ما فيه حضور مسجّل عشان تسجّل الانصراف.";
    default:
      return "ما انحفظ. تأكد من الإنترنت واضغط مرة ثانية.";
  }
}
