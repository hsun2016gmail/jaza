"use server";

import { revalidatePath } from "next/cache";
import { WEEK } from "@/lib/attendance";
import { requireOwner } from "@/lib/auth";
import { isDay } from "@/lib/day";
import { logError } from "@/lib/log-error";
import { createClient } from "@/lib/supabase";
import type { FormState } from "../_ui/form";

const time = (form: FormData, name: string) => {
  const value = String(form.get(name) ?? "").trim();
  return value ? (/^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined) : null;
};
const PROBLEMS: Record<string, string> = {
  bad_time: "الوقت غير صحيح. ما ينفع وقت ما جاء بعد، ولا دوام أطول من 20 ساعة.",
  overlap: "هذا الوقت يتداخل مع تسجيل ثانٍ في نفس اليوم.",
  not_found: "هذا التسجيل غير موجود. حدّث الصفحة.",
};

async function run(name: string, args: Record<string, unknown>): Promise<FormState> {
  const { error } = await (await createClient()).rpc(name, args);
  if (error) {
    if (PROBLEMS[error.message]) return { error: PROBLEMS[error.message] };
    logError(name, error);
    return { error: "ما انحفظ. تأكد من الإنترنت وحاول مرة ثانية" };
  }
  revalidatePath("/manage/attendance", "layout");
  return { error: "" };
}

export async function saveShift(user: string, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const [starts, ends] = [time(form, "starts"), time(form, "ends")];
  if (starts === undefined || ends === undefined || !starts !== !ends) return { error: "اكتب بداية الدوام ونهايته" };
  if (starts && starts === ends) return { error: "بداية الدوام ونهايته نفس الوقت" };
  return run("set_shift", { p_user: user, p_starts: starts, p_ends: ends, p_off: WEEK.flatMap((_, i) => (form.has(`off-${i}`) ? [i] : [])) });
}

/** تصحيح تسجيل، أو إضافة ناقص (بدون id)، أو حذفه (remove). */
export async function fixAttendance(user: string, id: string | null, remove: boolean, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const reason = String(form.get("reason") ?? "").trim();
  const [entered, left, day] = [time(form, "in"), time(form, "out"), form.get("day")];
  if (!remove && !entered) return { error: "اكتب وقت الحضور" };
  if (left === undefined) return { error: "وقت الانصراف غير صحيح" };
  if (!id && !isDay(day)) return { error: "اختر اليوم" };
  if (!reason) return { error: "اكتب السبب" };
  if (reason.length > 200) return { error: "السبب طويل، اختصره" };
  return run("fix_attendance", { p_user: user, p_id: id, p_day: id ? null : day, p_in: remove ? null : entered, p_out: remove ? null : left, p_reason: reason });
}
