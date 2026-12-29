/** الكلمات تتغير مع نشاط المنشأة. الحساب والصلاحيات نفسها لكل الأنشطة. */
const SERVICE = {
  /** رقم الطلب اليومي كبير في الإيصال، عشان ينادى به العميل */
  orders: false,
  items: "المنتجات والخدمات",
  theItem: "المنتج أو الخدمة",
  add: "أضف جديداً",
  new: "منتج أو خدمة جديدة",
  edit: "تعديل المنتج أو الخدمة",
  pick: "اختر منتجاً أو خدمة على الأقل",
  none: "ما فيه منتجات أو خدمات مضافة.",
  first: "أضف أول منتج أو خدمة مع السعر.",
  stopped: "الموقوف ما يظهر في شاشة البيع.",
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

/** eg: أمثلة تظهر تحت الحقول. كل نشاط له أمثلته، عشان ما تطلع أمثلة القهوة لغير الكوفي */
export const ACTIVITIES = {
  barber: { name: "حلاقة", one: "حلاق", the: "الحلاق", all: "الحلاقين", ...SERVICE, eg: { category: "شعر، ذقن، عناية", sizes: "عادي، طويل", extra: "غسيل شعر", reward: "قص مجاني", stock: "شفرات، مناديل، كريم", recipe: "شفرة 1، كريم 20", supplies: "شفرات ومناشف" } },
  cafe: { name: "كوفي", one: "موظف", the: "الموظف", all: "الموظفين", ...PRODUCT, eg: { category: "قهوة ساخنة، حلويات", sizes: "وسط، كبير", extra: "حليب شوفان", reward: "قهوة مجانية", stock: "حليب، بن، كوب كبير", recipe: "بن 18، حليب 200، كوب 1", supplies: "أكواب ومناديل" } },
  beauty: { name: "صالون تجميل وعناية", one: "موظف", the: "الموظف", all: "الموظفين", ...SERVICE, eg: { category: "شعر، أظافر، بشرة", sizes: "قصير، طويل", extra: "حمام زيت", reward: "جلسة مجانية", stock: "صبغة، كريم، مناشف", recipe: "صبغة 60، قفاز 2", supplies: "صبغات ومناشف" } },
  carwash: { name: "مغسلة سيارات", one: "عامل", the: "العامل", all: "العمال", ...SERVICE, eg: { category: "غسيل، تلميع", sizes: "صغيرة، جيب", extra: "تلميع كفرات", reward: "غسلة مجانية", stock: "شامبو، ملمّع، فوط", recipe: "شامبو 50، فوطة 1", supplies: "شامبو وفوط" } },
  repair: { name: "صيانة", one: "فني", the: "الفني", all: "الفنيين", ...SERVICE, eg: { category: "سباكة، كهرباء، قطع غيار", sizes: "مقاس نص بوصة، مقاس بوصة", extra: "تركيب", reward: "زيارة مجانية", stock: "أفياش، لمبات، مواسير", recipe: "فيش 1، سلك 2", supplies: "أدوات وقطع" } },
  tailor: { name: "خياطة", one: "خياط", the: "الخياط", all: "الخياطين", ...SERVICE, eg: { category: "ثياب، تعديل", sizes: "أطفال، كبار", extra: "تطريز", reward: "تعديل مجاني", stock: "قماش، أزرار، خيوط", recipe: "زر 6، سحّاب 1", supplies: "خيوط وأزرار" } },
  laundry: { name: "مغسلة ملابس", one: "عامل", the: "العامل", all: "العمال", ...SERVICE, eg: { category: "ثياب، بطانيات", sizes: "عادي، مستعجل", extra: "كوي", reward: "غسيل ثوب مجاني", stock: "صابون، علّاقات، أكياس", recipe: "صابون 30، علّاقة 1، كيس 1", supplies: "صابون وأكياس" } },
  other: { name: "خدمات أخرى", one: "موظف", the: "الموظف", all: "الموظفين", ...SERVICE, eg: { category: "خدمات، منتجات", sizes: "صغير، كبير", extra: "توصيل", reward: "خدمة مجانية", stock: "أكياس، علب، قطع", recipe: "كيس 1، علبة 1", supplies: "أدوات ومواد" } },
} as const;
export type Activity = keyof typeof ACTIVITIES;
export type Words = (typeof ACTIVITIES)[Activity];

export const isActivity = (x: unknown): x is Activity => typeof x === "string" && Object.hasOwn(ACTIVITIES, x);
export const wordsOf = (org: { activity?: string }): Words => ACTIVITIES[isActivity(org.activity) ? org.activity : "barber"];
export const ACTIVITY_OPTIONS = Object.entries(ACTIVITIES).map(([id, a]) => [id, a.name] as const);
