"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase";

export type LoginState = { error: string; email: string };

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { email, error: "اكتب البريد وكلمة المرور" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "invalid_credentials" || error.code === "validation_failed")
      return { email, error: "البريد أو كلمة المرور غير صحيحة" };
    if (error.code === "email_not_confirmed")
      return { email, error: "البريد غير مفعّل. اطلب من المالك تفعيله" };
    if (error.code === "user_banned") return { email, error: "هذا الحساب موقوف" };
    if (error.status === 429) return { email, error: "محاولات كثيرة. انتظر دقيقة وحاول مرة ثانية" };
    console.error("login failed", error.code, error.status);
    return { email, error: "تعذر الدخول الآن. تأكد من الإنترنت وحاول مرة ثانية" };
  }
  redirect("/home");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" }); // هذا الجهاز فقط
  redirect("/login");
}
