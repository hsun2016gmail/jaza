/** باقات الاشتراك. الأسعار هنا فقط، وتقسيم المميزات تفرضه قاعدة البيانات: 20270111000000_plans.sql */
export const PLANS = {
  basic: {
    name: "الأساسية",
    price: 9900, // هللة، شهرياً لكل فرع
    about: "للبيع والحسابات",
    features: ["بيع وإيصالات بالواتساب", "تقارير يومية وصافي الشهر", "مصاريف ورواتب ونسب", "منيو بالباركود", "أدوار جاهزة للموظفين"],
  },
  advanced: {
    name: "المتقدمة",
    price: 14900,
    about: "للكوفيهات والمحلات اللي عندها طلبات ومخزون",
    features: ["كل مميزات الأساسية", "شاشة تحضير للطلبات", "بيجر على جوال العميل", "نظام ولاء بالأختام أو النقاط", "مخزون ينقص مع كل بيعة"],
  },
  business: {
    name: "الأعمال",
    price: 19900,
    about: "للي عنده فريق يتابع دوامه",
    features: ["كل مميزات المتقدمة", "حضور وانصراف من موقع الفرع", "تأخير وغياب وساعات كل شهر", "صلاحيات خاصة لكل موظف"],
  },
} as const;
export type Plan = keyof typeof PLANS;
export const isPlan = (v: unknown): v is Plan => typeof v === "string" && Object.hasOwn(PLANS, v);

/** اللي يدفع سنة يدفع عشرة شهور. */
export const YEAR_PAYS = 10;
export const planPrice = (plan: Plan, branches: number, months: number) => PLANS[plan].price * branches * (months === 12 ? YEAR_PAYS : months);

/** كل ميزة مقفلة وأقل باقة فيها. */
export const FEATURES = {
  prep: { name: "شاشة التحضير والبيجر", plan: "advanced" },
  loyalty: { name: "نظام الولاء", plan: "advanced" },
  stock: { name: "المخزون", plan: "advanced" },
  attendance: { name: "البصمة والحضور", plan: "business" },
  permissions: { name: "الصلاحيات الخاصة", plan: "business" },
} as const satisfies Record<string, { name: string; plan: Plan }>;
export type Feature = keyof typeof FEATURES;

/** للعرض فقط، والمنع في قاعدة البيانات. بدون plan (قبل تشغيل ملف الباقات) كل شي مفتوح. */
export function hasFeature({ plan }: { plan?: Plan }, feature: Feature) {
  const order = Object.keys(PLANS);
  return !plan || order.indexOf(plan) >= order.indexOf(FEATURES[feature].plan);
}
