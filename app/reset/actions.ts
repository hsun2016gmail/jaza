"use server";

import { redirect } from "next/navigation";
import { createAdminClient, setPassword, WEAK } from "@/lib/admin";
import { createClient } from "@/lib/supabase";
import type { FormState } from "../(app)/manage/_ui/form";

export async function reset(token: string, _: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  // قبل استخدام الرابط، لأنه يشتغل مرة وحدة
  if (password.length < 8) return { error: WEAK };
  if (password !== form.get("again")) return { error: "الكلمتان مو نفس الشي. اكتبهما مرة ثانية" };
  const db = await createClient();
  const { data, error } = await db.auth.verifyOtp({ type: "recovery", token_hash: token });
  if (error || !data.user) return { error: "هذا الرابط انتهى أو انستخدم. اطلب رابطاً جديداً" };
  const problem = await setPassword(data.user.id, password);
  if (problem) {
    await db.auth.signOut({ scope: "local" });
    return { error: `${problem}. اطلب رابطاً جديداً` };
  }
  await db.auth.signOut({ scope: "others" }); // من كان داخلاً بالكلمة القديمة يطلع
  const closed = await createAdminClient()!.rpc("close_password_requests", { p_user_id: data.user.id });
  if (closed.error) console.error("close_password_requests failed", closed.error.code);
  redirect("/home");
}
