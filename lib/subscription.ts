import { businessDay } from "./day";

type Org = { timezone: string; day_start_hour: number; trial_last_day?: string | null; suspended?: boolean };

/** للعرض فقط. المنع الفعلي في قاعدة البيانات: private.check_subscription */
export const sellingStopped = (org: Org) =>
  !!org.suspended ||
  (!!org.trial_last_day && businessDay(new Date(), org.timezone, org.day_start_hour) > org.trial_last_day);

export const STOPPED = "البيع متوقف لأن فترة التجربة انتهت أو الاشتراك موقوف. إيصالاتك وتقاريرك محفوظة. تواصل مع كاشير جازة للتفعيل";
