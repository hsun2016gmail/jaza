export type PrepOrder = {
  id: string;
  order_no: number;
  minutes: number;
  voided: boolean;
  items: { name: string; options: string; qty: number }[];
};
export type PrepQueue = { waiting: PrepOrder[]; ready: { id: string; order_no: number }[] };

/** بعدها يظهر الطلب بالأحمر */
export const LATE_MINUTES = 10;

export const waited = (minutes: number) =>
  minutes < 1 ? "الآن" : minutes < 60 ? `منذ ${minutes} د` : `منذ ${Math.floor(minutes / 60)} س و${minutes % 60} د`;

/** هل وصل طلب ما كان موجوداً؟ الطلب اللي رجع من «الجاهز» مو جديد. */
export const hasNew = (before: PrepQueue, after: PrepQueue) => {
  const known = new Set([...before.waiting, ...before.ready].map((o) => o.id));
  return after.waiting.some((o) => !known.has(o.id));
};
