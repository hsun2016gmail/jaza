"use server";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createAdminClient, createLogin, deleteLogin, WEAK } from "@/lib/admin";
import { parseCode } from "@/lib/hq";
import { ACTIVITIES, isActivity } from "@/lib/activity";
import { alertLater } from "@/lib/push";
import { createClient } from "@/lib/supabase";
import { whatsappNumber } from "@/lib/whatsapp";
import type { FormState } from "../(app)/manage/_ui/form";

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const FAILED = "ما اكتمل التسجيل. حاول مرة ثانية";

/** بصمة لعنوان الجهاز بدل العنوان نفسه، لحد عدد المحاولات فقط. */
async function visitor() {
  const h = await headers();
  const ip = h.get("x-nf-client-connection-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update(ip).digest("hex");
}

export async function signup(_: FormState, form: FormData): Promise<FormState> {
  const [salon, owner] = [text(form, "salon"), text(form, "owner")];
  const activity = text(form, "activity");
  if (!isActivity(activity)) return { error: "اختر نشاطك" };
  if (!salon) return { error: "اكتب اسم المنشأة" };
  if (!owner) return { error: "اكتب اسمك" };
  if (salon.length > 100 || owner.length > 100) return { error: "فيه اسم طويل، اختصره" };
  const phone = whatsappNumber(text(form, "phone"));
  if (!phone) return { error: "رقم الجوال غير صحيح. اكتبه مثل 0501234567" };
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return { error: WEAK };
  if (text(form, "website")) return { error: FAILED };

  const admin = createAdminClient();
  if (!admin) return { error: "التسجيل غير متاح حالياً" };
  const begin = await admin.rpc("begin_signup", { p_ip_hash: await visitor() });
  if (begin.error) {
    console.error("begin_signup failed", begin.error.code, begin.error.message);
    return { error: "التسجيل غير متاح حالياً. حاول بعد قليل" };
  }
  if (!begin.data) return { error: "التسجيلات كثيرة الآن. حاول بعد ساعة أو كلمنا واتساب" };

  const email = text(form, "email");
  const account = await createLogin(email, password);
  if ("error" in account) return account;
  const { data: org, error } = await admin.rpc("finish_signup", {
    p_user_id: account.id,
    p_org: salon,
    p_owner: owner,
    p_phone: phone,
  });
  if (error) {
    console.error("finish_signup failed", error.code, error.message);
    await deleteLogin(account.id); // ما نترك حساباً بدون منشأة
    return { error: FAILED };
  }
  // النشاط يغيّر الكلمات فقط، ويقدر المالك يعدّله من الإعدادات، فما نلغي التسجيل لو فشل
  const chosen = await admin.from("organizations").update({ activity, sell_without_worker: activity === "cafe" }).eq("id", org);
  if (chosen.error) console.error("signup activity failed", chosen.error.code, chosen.error.message);
  alertLater(
    { title: "مشترك جديد سجّل", body: `${salon}، ${ACTIVITIES[activity].name}، ${owner}`, url: `/hq/subscribers/${org}`, tag: org },
    { permission: "subscribers" },
  );
  const code = parseCode(text(form, "ref"));
  if (code) {
    const referral = await admin.rpc("attach_referral", { p_org_id: org, p_code: code });
    if (referral.error) console.error("attach_referral failed", referral.error.code, referral.error.message);
  }
  const session = await (await createClient()).auth.signInWithPassword({ email, password });
  redirect(session.error ? "/login" : "/home");
}
