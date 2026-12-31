import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { HqMe, HqPermission } from "./hq";
import type { Plan } from "./plans";
import type { Shop } from "./shop";
import { can, homeOf, type Permission } from "./permissions";
import { createClient } from "./supabase";

type Person = {
  userId: string;
  /** ناقصة لين يتشغّل ملف الصلاحيات */
  permissions?: string[];
  name: string;
  org: {
    id: string;
    name: string;
    timezone: string;
    day_start_hour: number;
    trial_last_day?: string | null;
    suspended?: boolean;
    /** دفع اشتراكاً. ناقصة لين يتشغّل ملف JAZA HQ */
    subscribed?: boolean;
    /** ناقصة لين يتشغّل ملف الباقات */
    plan?: Plan;
    /** الثلاثة غير موجودة لين يتشغّل ملف أنشطة الخدمات */
    activity?: string;
    sell_without_worker?: boolean;
    cashier_max_discount?: number;
    /** عدد الأختام للمكافأة. صفر = الولاء موقوف، وناقصة لين يتشغّل ملف الولاء */
    loyalty_every?: number;
    loyalty_value?: number;
    loyalty_reward?: string;
    /** هللات النقطة. صفر = مو نظام نقاط، وناقصة لين يتشغّل ملف النقاط */
    loyalty_points_per?: number;
    loyalty_months?: number;
    /** ألوان بطاقة العميل. فاضي = لون جازة */
    card_color?: string;
    card_accent?: string;
    /** ناقصة لين يتشغّل ملف المنيو */
    menu_on?: boolean;
    /** ناقصة لين يتشغّل ملف التحضير */
    prep_on?: boolean;
    /** ناقصة لين يتشغّل ملف البيجر */
    pager_on?: boolean;
    /** ورقة اليومية: ميزة خاصة لمنشأة مالك النظام */
    sheet_on?: boolean;
    pager_message?: string;
    /** الكاشير يسجّل ديون العملاء. ناقصة لين يتشغّل ملف المهام والديون */
    debts_staff?: boolean;
  } & Shop;
};
export type Me =
  | (Person & { role: "owner"; branch: null })
  | (Person & { role: "cashier"; branch: { id: string; name: string; /** ناقص لين يتشغّل ملف الحضور */ lat?: number | null } });

const claims = cache(async () => (await (await createClient()).auth.getClaims()).data?.claims ?? null);
export const isSignedIn = async () => !!(await claims());
/** رقم حساب الدخول، لموظف الإدارة اللي ما له منشأة. */
export async function requireUserId() {
  return (await claims())?.sub ?? redirect("/login");
}

/**
 * الشاشات تطلب بياناتها مع requireMe في نفس اللحظة (Promise.all) لأن كل رحلة لقاعدة البيانات لها وقت.
 * هذا آمن: RLS تحدد ما يرجع لكل مستخدم، وrequireMe يحوّل غير المصرح له قبل عرض أي شيء.
 */

/** المستخدم الحالي. يحوّل لصفحة الدخول إذا ما فيه جلسة، ولصفحة التنبيه إذا الحساب موقوف أو بدون منشأة. */
export const requireMe = cache(async (): Promise<Me> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth) redirect("/login");

  const { data, error } = await supabase
    .from("profiles")
    .select("*, org:organizations(*), branch:branches(*)")
    .eq("user_id", auth.claims.sub)
    .maybeSingle();
  if (error) throw new Error(`تعذر قراءة حساب المستخدم: ${error.message}`);
  // موظف إدارة جازة حسابه بدون منشأة
  if (!data?.active || !data.org) redirect((await hqMe()) ? "/hq" : "/no-access");

  return { ...data, userId: auth.claims.sub } as unknown as Me;
});

/** للشاشات والأوامر الخاصة بالمالك. الكاشير يرجع للصفحة الرئيسية. */
export async function requireOwner() {
  const me = await requireMe();
  if (me.role !== "owner") redirect(homeOf(me));
  return me;
}

/** للشاشات اللي تحتاج صلاحية. غير المصرح له يروح لأول شاشة تخصه. */
export async function requireCan(p: Permission) {
  const me = await requireMe();
  if (!can(me, p)) redirect(homeOf(me));
  return me;
}

/** مالك النظام. ما له صلاحية على مبيعات المنشآت المشتركة. */
export const isPlatformAdmin = cache(async () => {
  return (await (await createClient()).rpc("is_platform_admin")).data === true;
});

/** حساب المستخدم في JAZA HQ. null لأي أحد خارج إدارة الشركة. */
export const hqMe = cache(async (): Promise<HqMe | null> => {
  const { data, error } = await (await createClient()).rpc("hq_me");
  if (!error) return data as HqMe | null;
  // قبل تشغيل ملف HQ: المالك فقط
  return (await isPlatformAdmin()) ? { owner: true, name: "", permissions: ["subscribers", "billing", "support"] } : null;
});

/** لشاشات وأوامر JAZA HQ. "owner" للمالك فقط، وبدون صلاحية يكفي أنه من الإدارة. */
export async function requireHq(p?: HqPermission | "owner"): Promise<HqMe> {
  if (!(await isSignedIn())) redirect("/login");
  const me = await hqMe();
  if (!me) redirect("/sell");
  if (p && (p === "owner" ? !me.owner : !me.permissions.includes(p))) redirect("/hq");
  return me;
}
