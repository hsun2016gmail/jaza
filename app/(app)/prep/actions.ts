"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { logError } from "@/lib/log-error";
import { createClient } from "@/lib/supabase";
import type { FormState } from "../manage/_ui/form";

export async function switchPrep(on: boolean) {
  const me = await requireOwner();
  const { error } = await (await createClient()).from("organizations").update({ prep_on: on === true, ...(!on && me.org.pager_on && { pager_on: false }) }).eq("id", me.org.id).select("id").single();
  if (error) throw new Error(`تعذر حفظ شاشة التحضير: ${error.message}`);
  revalidatePath("/", "layout"); // القائمة تتغير معها
}

export async function savePager(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const pager_message = String(form.get("message") ?? "").trim();
  if (pager_message.length > 100) return { error: "الرسالة طويلة، اختصرها إلى 100 حرف" };
  const pager_on = form.has("on");
  const { data, error } = await (await createClient())
    .from("organizations")
    .update({ pager_on, pager_message, ...(pager_on && { prep_on: true }) })
    .eq("id", me.org.id)
    .select("id");
  if (error || !data.length) {
    logError("savePager", error);
    return { error: "ما انحفظ. حاول مرة ثانية" };
  }
  revalidatePath("/", "layout");
  redirect("/prep");
}
