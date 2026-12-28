import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

/**
 * اتصال بالمفتاح السري: يتجاوز كل صلاحيات RLS. استخدمه فقط لإدارة حسابات الدخول،
 * وبعد requireOwner والتأكد أن الهدف من نفس المنشأة، أو بعد requirePlatformAdmin.
 */
export function createAdminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  return createClient(supabaseEnv().url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const NO_SECRET = "إدارة حسابات الدخول غير مجهزة: المفتاح السري ناقص على الخادم";
export const WEAK = "كلمة المرور لازم 8 أحرف أو أكثر";

/** ينشئ حساب دخول جديد. تأكد من صلاحية المستخدم قبلها. */
export async function createLogin(rawEmail: string, password: string): Promise<{ id: string } | { error: string }> {
  const email = rawEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "اكتب بريداً صحيحاً" };
  if (password.length < 8) return { error: WEAK };
  const admin = createAdminClient();
  if (!admin) return { error: NO_SECRET };
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (!error) return { id: data.user.id };
  if (error.code === "email_exists") return { error: "هذا البريد مستخدم لحساب ثاني" };
  if (error.code === "email_address_invalid" || error.code === "validation_failed") return { error: "اكتب بريداً صحيحاً" };
  if (error.code === "weak_password") return { error: "كلمة المرور ضعيفة، اختر أقوى منها" };
  console.error("create login failed", error.code, error.status);
  return { error: "ما انضاف الحساب. حاول مرة ثانية" };
}

/** للتراجع عن حساب أنشأناه الآن ولم يكتمل ربطه. */
export async function deleteLogin(id: string) {
  const result = await createAdminClient()?.auth.admin.deleteUser(id);
  if (result?.error) console.error("delete login failed", result.error.code);
}

/** يغيّر كلمة مرور حساب. تأكد من الصلاحية على هذا الحساب قبلها. يرجع رسالة إذا فشل. */
export async function setPassword(id: string, password: string): Promise<string | null> {
  if (password.length < 8) return WEAK;
  const admin = createAdminClient();
  if (!admin) return NO_SECRET;
  const { error } = await admin.auth.admin.updateUserById(id, { password });
  if (!error) return null;
  console.error("set password failed", error.code, error.status);
  return error.code === "weak_password" ? "كلمة المرور ضعيفة، اختر أقوى منها" : "ما تغيّرت كلمة المرور. حاول مرة ثانية";
}
