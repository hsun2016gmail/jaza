/** خطأ من سجل المنشأة، مثل ما يقرأه موظف الدعم. */
export type AppError = { id: number; user_name: string; same: boolean; place: string; message: string; code: string; device: string; times: number; last_at: string };

const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** المسار بدون أرقام السجلات ولا اللي بعد علامة الاستفهام (بحث فيه جوال عميل مثلاً). */
export const cleanPlace = (url: string) => (URL.canParse(url, "http://x") ? new URL(url, "http://x").pathname.replace(ID, "*") : "").slice(0, 200);

/** يشيل أي رقم طويل أو بريد أو صورة، عشان ما تنحفظ بيانات عميل مع الخطأ. */
export const cleanMessage = (text: string) =>
  text.replace(ID, "*").replace(/data:\S+/g, "*").replace(/[^\s"'<>]+@[^\s"'<>]+/g, "*").replace(/\+?[\d٠-٩][\d٠-٩ -]{5,}[\d٠-٩]/g, "*").trim().slice(0, 300);

export function deviceOf(agent: string) {
  return /iPhone/.test(agent) ? "آيفون" : /iPad/.test(agent) ? "آيباد" : /Android/.test(agent) ? "أندرويد" : /Windows/.test(agent) ? "كمبيوتر ويندوز" : /Mac/.test(agent) ? "ماك أو آيباد" : "";
}

/** أخطاء متصفح ما لها علاقة بالنظام: إضافات، وانقطاع إنترنت، وتنبيه ما يضر. */
export const isNoise = (message: string) => !message || /^Script error|ResizeObserver|Failed to fetch|Load failed|NetworkError|AbortError|aborted|extension:\/\//i.test(message);

const PLACES: [string, string][] = [
  ["/home", "الرئيسية"], ["/sell", "البيع"], ["/receipts", "الإيصالات"], ["/prep", "شاشة التحضير"], ["/report/review", "قائمة المراجعة"], ["/report", "التقرير اليومي"],
  ["/accounts/wages", "الرواتب والنسب"], ["/accounts/fixed", "الإيجار والثابت"], ["/accounts", "صافي الشهر"], ["/expenses", "المصاريف"],
  ["/stock/recipes", "المكونات"], ["/stock", "المخزون"], ["/manage/services", "المنتجات والخدمات"], ["/manage/menu", "المنيو"], ["/manage/barbers", "العمال"],
  ["/manage/cashiers", "الفريق والصلاحيات"], ["/manage/loyalty", "العملاء والولاء"], ["/manage/branches", "الفروع"], ["/manage/shop", "الشعار وبيانات المحل"],
  ["/manage/settings", "إعدادات المنشأة"], ["/support", "الدعم والمشاكل"], ["/hq", "إدارة جازة"],
];
export const placeName = (place: string) => PLACES.find(([p]) => place === p || place.startsWith(`${p}/`))?.[1] ?? "شاشة غير معروفة";

/** معنى الخطأ بكلام يفهمه موظف الدعم، مع وش يسوي. */
export function explain({ code, message }: Pick<AppError, "code" | "message">) {
  const has = (r: RegExp) => r.test(`${code} ${message}`);
  if (has(/ChunkLoadError|Loading chunk|Failed to load chunk|Failed to find Server Action/i)) return "الصفحة عنده قديمة بعد تحديث النظام. خلّه يحدّث الصفحة.";
  if (has(/PGRST30\d|JWT/)) return "انتهت جلسة دخوله. خلّه يخرج ويدخل من جديد.";
  if (has(/42501|permission denied|not_allowed/)) return "حسابه ما عنده صلاحية على هذا الشي. راجع صلاحياته.";
  if (has(/PGRST20[245]|schema cache|does not exist/)) return "ملف تحديث ما تشغّل في قاعدة البيانات.";
  if (has(/57014|timeout|fetch failed|ETIMEDOUT|ECONN/i)) return "قاعدة البيانات تأخرت أو انقطع الاتصال فيها. خلّه يحاول مرة ثانية.";
  if (has(/23505|duplicate key/)) return "نفس الشي مسجّل من قبل.";
  if (has(/2351[34]|23502|22P02|22001|2200[37]|violates/)) return "قيمة ما يقبلها النظام في إحدى الخانات.";
  return code === "client" ? "خطأ في الصفحة على جهازه. جرّب نفس خطواته." : "خطأ غير معتاد. جرّب نفس خطواته، واحتفظ بالتفاصيل للمطوّر.";
}
