"use server";

import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { isDay } from "@/lib/day";
import { logError } from "@/lib/log-error";
import { formLines } from "@/lib/sheet";
import { STOPPED } from "@/lib/subscription";
import { createClient } from "@/lib/supabase";
import { whatsappNumber } from "@/lib/whatsapp";
import type { FormState } from "../../../manage/_ui/form";

const PAGE = "/sell/sheet/whatsapp";

export async function linkPhone(barber: string, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const text = String(form.get("phone") ?? "").trim();
  const phone = text ? whatsappNumber(text) : null;
  if (text && !phone) return { error: "رقم الجوال غير صحيح. مثال: 0501234567" };
  const { error } = await (await createClient()).rpc("link_sheet_phone", { p_barber_id: barber, p_phone: phone });
  if (error) {
    if (error.message === "phone_used") return { error: "هذا الرقم مربوط بموظف ثاني" };
    logError("link_sheet_phone", error);
    return { error: "ما انحفظ الرقم. حاول مرة ثانية" };
  }
  redirect(PAGE);
}

const MESSAGES: Record<string, string> = {
  subscription_ended: STOPPED,
  duplicate_sheet: "نفس المبالغ مسجّلة لنفس اليوم. إذا هذه بدلها علّم على خيار البدل",
  barber_unavailable: "هذا الموظف موقوف. فعّله من الموظفين ثم اعتمدها",
  branch_inactive: "هذا الفرع موقوف حالياً",
  bad_day: "اختر يوماً خلال آخر 31 يوماً",
};

async function review(id: string, day: string, lines: unknown[], replace: boolean): Promise<FormState> {
  const { error } = await (await createClient()).rpc("review_sheet_photo", { p_id: id, p_day: day, p_lines: lines, p_replace: replace });
  if (!error) redirect(PAGE);
  if (!MESSAGES[error.message]) logError("review_sheet_photo", error);
  return { error: MESSAGES[error.message] ?? "ما انحفظت المراجعة. حاول مرة ثانية" };
}

export async function approve(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const lines = formLines(form);
  if (typeof lines === "string") return { error: lines };
  const day = form.get("day");
  if (!isDay(day)) return { error: "اختر اليوم" };
  return review(id, day, lines, form.get("replace") === "on");
}

export async function dismiss(id: string, day: string) {
  await requireOwner();
  const { error } = await review(id, day, [], false);
  throw new Error(error); // تظهر شاشة الخطأ بدل ما يظن أنها انشالت
}
