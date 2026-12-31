"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { createAdminClient } from "@/lib/admin";
import { sendAlert } from "@/lib/push";
import { mailResetLink } from "@/lib/reset-link";
import { visitor } from "@/lib/visitor";
import type { FormState } from "../(app)/manage/_ui/form";

const FAILED = "ما وصل الطلب. حاول مرة ثانية، أو كلمنا واتساب";

export async function forgot(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return { error: "اكتب بريدك الصحيح" };
  const admin = createAdminClient();
  if (!admin) return { error: FAILED };
  const { data, error } = await admin.rpc("open_password_request", { p_email: email, p_ip_hash: await visitor() });
  if (error) {
    console.error("open_password_request failed", error.code, error.message);
    return { error: FAILED };
  }
  const r = data as { limited?: true; id?: string; name?: string; org?: string };
  if (r.limited) return { error: "محاولات كثيرة. حاول بعد ساعة، أو كلمنا واتساب" };
  // بعد الرد، فالوقت والكلام نفسه سواء كان البريد مسجلاً أو لا
  if (r.id)
    after(async () => {
      if (await mailResetLink(email)) return;
      const wait = await admin.rpc("wait_password_request", { p_id: r.id });
      if (wait.error) console.error("wait_password_request failed", wait.error.code);
      if (wait.data) await sendAlert({ title: "طلب كلمة مرور جديدة", body: `${r.org}، ${r.name}`, url: "/hq", tag: `password-${r.id}` }, { permission: "owner" });
    });
  redirect("/forgot?sent=1");
}
