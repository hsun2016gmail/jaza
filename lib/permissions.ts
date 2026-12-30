/** صلاحيات الموظف. نفس القائمة في قاعدة البيانات، وهي اللي تفرضها. */
export const PERMISSIONS = {
  sell: "تسجيل البيع",
  discount: "إعطاء خصم",
  void: "إلغاء عمليات اليوم",
  void_any: "إلغاء عمليات الأيام السابقة",
  report: "التقرير وكل الإيصالات",
  expenses: "المصاريف",
  stock: "المخزون: استلام وتالف وجرد",
  prep: "شاشة التحضير",
} as const;
export type Permission = keyof typeof PERMISSIONS;

/** أدوار جاهزة: كل دور قائمة صلاحيات، والمالك يعدّل عليها. */
export const JOBS: { name: string; permissions: Permission[] }[] = [
  { name: "كاشير", permissions: ["sell", "discount", "void", "report", "expenses"] },
  { name: "كاشير بيع فقط", permissions: ["sell"] },
  { name: "مشرف", permissions: ["sell", "discount", "void", "void_any", "report", "expenses", "stock", "prep"] },
  { name: "باريستا", permissions: ["prep"] },
  { name: "محاسب", permissions: ["report", "expenses"] },
  { name: "حضور فقط", permissions: [] },
];
export const CUSTOM = "موظف";

/** permissions ناقصة قبل تشغيل ملف الصلاحيات، والوضع وقتها هو دور الكاشير. */
type Account = { role?: string; permissions?: string[] };

export function can(who: Account, p: Permission) {
  return who.role === "owner" || (who.permissions ?? JOBS[0].permissions).includes(p);
}

export function jobOf({ permissions = JOBS[0].permissions }: Account) {
  const same = (list: string[]) => list.length === permissions.length && list.every((p) => permissions.includes(p));
  return JOBS.find((j) => same(j.permissions))?.name ?? CUSTOM;
}

/** أول شاشة يقدر يفتحها. */
export function homeOf(who: Account) {
  if (who.role === "owner") return "/home";
  return can(who, "sell") ? "/sell" : can(who, "report") ? "/report" : can(who, "expenses") ? "/expenses" : can(who, "stock") ? "/stock" : can(who, "prep") ? "/prep" : "/attend";
}
