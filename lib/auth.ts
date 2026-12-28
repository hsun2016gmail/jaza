import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase";

type Person = {
  userId: string;
  name: string;
  org: {
    id: string;
    name: string;
    timezone: string;
    day_start_hour: number;
    trial_last_day?: string | null;
    suspended?: boolean;
  };
};
export type Me =
  | (Person & { role: "owner"; branch: null })
  | (Person & { role: "cashier"; branch: { id: string; name: string } });

export const isSignedIn = cache(async () => {
  const supabase = await createClient();
  return !!(await supabase.auth.getClaims()).data;
});

/** المستخدم الحالي. يحوّل لصفحة الدخول إذا ما فيه جلسة، ولصفحة التنبيه إذا الحساب موقوف أو بدون منشأة. */
export const requireMe = cache(async (): Promise<Me> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth) redirect("/login");

  const { data, error } = await supabase
    .from("profiles")
    .select("name, role, active, org:organizations(*), branch:branches(id, name)")
    .eq("user_id", auth.claims.sub)
    .maybeSingle();
  if (error) throw new Error(`تعذر قراءة حساب المستخدم: ${error.message}`);
  if (!data?.active || !data.org) redirect("/no-access");

  return { ...data, userId: auth.claims.sub } as unknown as Me;
});

/** للشاشات والأوامر الخاصة بالمالك. الكاشير يرجع للصفحة الرئيسية. */
export async function requireOwner() {
  const me = await requireMe();
  if (me.role !== "owner") redirect("/");
  return me;
}

/** مدير النظام: يضيف الصالونات المشتركة. ما له صلاحية على مبيعاتها. */
export const isPlatformAdmin = cache(async () => {
  if ((await requireMe()).role !== "owner") return false;
  return (await (await createClient()).rpc("is_platform_admin")).data === true;
});

export async function requirePlatformAdmin() {
  if (!(await isPlatformAdmin())) redirect("/");
}
