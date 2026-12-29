import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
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
    /** الثلاثة غير موجودة لين يتشغّل ملف أنشطة الخدمات */
    activity?: string;
    sell_without_worker?: boolean;
    cashier_max_discount?: number;
    /** عدد الأختام للمكافأة. صفر = الولاء موقوف، وناقصة لين يتشغّل ملف الولاء */
    loyalty_every?: number;
    loyalty_value?: number;
    loyalty_reward?: string;
    /** ناقصة لين يتشغّل ملف المنيو */
    menu_on?: boolean;
    /** ناقصة لين يتشغّل ملف التحضير */
    prep_on?: boolean;
  } & Shop;
};
export type Me =
  | (Person & { role: "owner"; branch: null })
  | (Person & { role: "cashier"; branch: { id: string; name: string } });

export const isSignedIn = cache(async () => {
  const supabase = await createClient();
  return !!(await supabase.auth.getClaims()).data;
});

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
    .select("*, org:organizations(*), branch:branches(id, name)")
    .eq("user_id", auth.claims.sub)
    .maybeSingle();
  if (error) throw new Error(`تعذر قراءة حساب المستخدم: ${error.message}`);
  if (!data?.active || !data.org) redirect("/no-access");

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

/** مدير النظام: يضيف المنشآت المشتركة. ما له صلاحية على مبيعاتها. */
export const isPlatformAdmin = cache(async () => {
  return (await (await createClient()).rpc("is_platform_admin")).data === true;
});

export async function requirePlatformAdmin() {
  const [, admin] = await Promise.all([requireMe(), isPlatformAdmin()]);
  if (!admin) redirect("/sell");
}
