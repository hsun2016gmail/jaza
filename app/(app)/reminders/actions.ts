"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/admin";
import { requireOwner } from "@/lib/auth";
import { isDay } from "@/lib/day";
import { saveRpc } from "@/lib/save-rpc";
import type { FormState } from "../manage/_ui/form";

export async function addReminder(_: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const text = (name: string) => String(form.get(name) ?? "").trim();
  if (text("text").length < 2 || text("text").length > 200) return { error: "اكتب التذكير، من حرفين إلى 200 حرف" };
  if (!isDay(text("day")) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(text("time"))) return { error: "اختر اليوم والوقت" };
  if (!["", "day", "week", "month"].includes(text("repeat"))) return { error: "اختر التكرار" };
  const error = await saveRpc(
    "add_reminder",
    { p_text: text("text"), p_at: `${text("day")}T${text("time")}:00`, p_repeat: text("repeat"), p_request_id: text("request") },
    { invalid_time: "الوقت فات. اختر وقتاً بعد الآن", too_many: "عندك 100 تذكير مفتوح. أوقف بعضها أولاً" },
  );
  if (error) return { error };
  // قاعدة البيانات تنادي هذا الرابط وقت التذكير
  const site = process.env.URL;
  if (site?.startsWith("https://")) {
    const saved = await createAdminClient()?.rpc("set_site", { p_url: new URL(site).origin });
    if (saved?.error) console.error("set_site failed", saved.error.code);
  }
  redirect("/reminders");
}

export async function closeReminder(id: string, stop: boolean): Promise<string | null> {
  await requireOwner();
  const error = await saveRpc("close_reminder", { p_id: id, p_stop: stop });
  if (!error) revalidatePath("/reminders");
  return error;
}
