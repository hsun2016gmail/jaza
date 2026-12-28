"use server";

import { redirect } from "next/navigation";
import { createLogin, deleteLogin, setPassword } from "@/lib/admin";
import { requirePlatformAdmin } from "@/lib/auth";
import { isDay } from "@/lib/day";
import { latinDigits } from "@/lib/money";
import { createClient } from "@/lib/supabase";
import { getSubscribers } from "./data";
import type { FormState } from "../manage/_ui/form";

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

export async function addSubscriber(_: FormState, form: FormData): Promise<FormState> {
  await requirePlatformAdmin();
  const [name, owner] = [text(form, "name"), text(form, "owner")];
  if (!name) return { error: "اكتب اسم الصالون" };
  if (!owner) return { error: "اكتب اسم المالك" };
  if (name.length > 100 || owner.length > 100) return { error: "فيه اسم طويل، اختصره" };
  const days = latinDigits(text(form, "days"));
  if (!/^\d{1,3}$/.test(days) || +days < 1 || +days > 365) return { error: "مدة التجربة من 1 إلى 365 يوماً" };

  const login = await createLogin(text(form, "email"), String(form.get("password") ?? ""));
  if ("error" in login) return login;

  const { error } = await (await createClient()).rpc("add_subscriber", {
    p_user_id: login.id,
    p_org: name,
    p_owner: owner,
    p_trial_days: +days,
  });
  if (error) {
    console.error("add_subscriber failed", error.code, error.message);
    await deleteLogin(login.id); // ما نترك حساباً بدون صالون
    return { error: "ما انضاف الصالون. حاول مرة ثانية" };
  }
  redirect("/subscribers");
}

export async function saveSubscriber(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requirePlatformAdmin();
  const day = text(form, "last_day");
  if (day && !isDay(day)) return { error: "التاريخ غير صحيح" };

  const password = String(form.get("password") ?? "");
  if (password) {
    // القائمة ما فيها إلا ملاك الصالونات المشتركة، فما يتغيّر بها حساب غيرهم
    const owner = (await getSubscribers()).find((s) => s.id === id)?.owner_id;
    if (!owner) return { error: "هذا الصالون غير موجود" };
    const problem = await setPassword(owner, password);
    if (problem) return { error: problem };
  }
  const { error } = await (await createClient()).rpc("set_subscriber", {
    p_org_id: id,
    p_trial_last_day: day || null,
    p_suspended: !form.has("active"),
  });
  if (error) {
    console.error("set_subscriber failed", error.code, error.message);
    return { error: "ما انحفظ. تأكد من الإنترنت وحاول مرة ثانية" };
  }
  redirect("/subscribers");
}
