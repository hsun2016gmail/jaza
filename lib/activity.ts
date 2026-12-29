/** الكلمات تتغير مع نشاط المنشأة. الحساب والصلاحيات نفسها لكل الأنشطة. */
const SERVICE = {
  /** رقم الطلب اليومي كبير في الإيصال، عشان ينادى به العميل */
  orders: false,
  items: "الخدمات",
  theItem: "الخدمة",
  add: "أضف خدمة",
  new: "خدمة جديدة",
  edit: "تعديل الخدمة",
  pick: "اختر خدمة واحدة على الأقل",
  none: "ما فيه خدمات مضافة.",
  first: "أضف أول خدمة مع سعرها.",
  stopped: "الخدمة الموقوفة ما تظهر في شاشة البيع.",
};
const PRODUCT: typeof SERVICE = {
  orders: true,
  items: "المنتجات",
  theItem: "المنتج",
  add: "أضف منتجاً",
  new: "منتج جديد",
  edit: "تعديل المنتج",
  pick: "اختر منتجاً واحداً على الأقل",
  none: "ما فيه منتجات مضافة.",
  first: "أضف أول منتج، مثل قهوة اليوم، مع سعره.",
  stopped: "المنتج الموقوف ما يظهر في شاشة البيع.",
};

export const ACTIVITIES = {
  barber: { name: "حلاقة", one: "حلاق", the: "الحلاق", all: "الحلاقين", ...SERVICE },
  cafe: { name: "كوفي", one: "موظف", the: "الموظف", all: "الموظفين", ...PRODUCT },
  beauty: { name: "صالون تجميل وعناية", one: "موظف", the: "الموظف", all: "الموظفين", ...SERVICE },
  carwash: { name: "مغسلة سيارات", one: "عامل", the: "العامل", all: "العمال", ...SERVICE },
  repair: { name: "صيانة", one: "فني", the: "الفني", all: "الفنيين", ...SERVICE },
  tailor: { name: "خياطة", one: "خياط", the: "الخياط", all: "الخياطين", ...SERVICE },
  laundry: { name: "مغسلة ملابس", one: "عامل", the: "العامل", all: "العمال", ...SERVICE },
  other: { name: "خدمات أخرى", one: "موظف", the: "الموظف", all: "الموظفين", ...SERVICE },
} as const;
export type Activity = keyof typeof ACTIVITIES;
export type Words = (typeof ACTIVITIES)[Activity];

export const isActivity = (x: unknown): x is Activity => typeof x === "string" && Object.hasOwn(ACTIVITIES, x);
export const wordsOf = (org: { activity?: string }): Words => ACTIVITIES[isActivity(org.activity) ? org.activity : "barber"];
export const ACTIVITY_OPTIONS = Object.entries(ACTIVITIES).map(([id, a]) => [id, a.name] as const);
