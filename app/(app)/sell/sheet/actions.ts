"use server";

import { redirect } from "next/navigation";
import { requireCan } from "@/lib/auth";
import { logError } from "@/lib/log-error";
import { canReadSheets, readSheet } from "@/lib/read-sheet";
import { parseAmounts, type SheetRead } from "@/lib/sheet";
import { UUID } from "@/lib/shop";
import { STOPPED } from "@/lib/subscription";
import { createClient } from "@/lib/supabase";
import type { FormState } from "../../manage/_ui/form";

const BY_HAND = "اكتب المبالغ تحت بنفسك، أو جرّب مرة ثانية";

export async function readPhoto(branch: string, image: string): Promise<{ read: SheetRead } | { error: string }> {
  await requireCan("sell");
  const jpeg = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/.exec(image)?.[1];
  if (!jpeg || image.length > 700_000 || !canReadSheets()) return { error: `ما قدرنا نقرأ هذه الصورة. ${BY_HAND}` };
  const { data: allowed, error } = await (await createClient()).rpc("begin_sheet_read", { p_branch_id: branch });
  if (error) {
    logError("begin_sheet_read", error);
    return { error: `ما قدرنا نقرأ الصورة الآن. ${BY_HAND}` };
  }
  if (!allowed) return { error: "وصلتوا حد قراءة الصور لليوم. اكتب المبالغ تحت بنفسك" };
  try {
    const read = await readSheet(jpeg);
    return read ? { read } : { error: `ما لقينا مبالغ واضحة في الصورة. صوّر الورقة من فوق بإضاءة زينة. ${BY_HAND}` };
  } catch (e) {
    logError("readSheet", { message: e instanceof Error ? e.message.slice(0, 200) : "" });
    return { error: `قراءة الصور متعطلة الآن. ${BY_HAND}` };
  }
}

const MESSAGES: Record<string, string> = {
  subscription_ended: STOPPED,
  duplicate_sheet: "هذه المبيعات مسجّلة من قبل لنفس الشخص واليوم. تلقاها تحت",
  barber_unavailable: "هذا الموظف لم يعد متاحاً في الفرع. اختر غيره",
  branch_inactive: "هذا الفرع موقوف حالياً",
  not_allowed: "ما عندك صلاحية تسجيل الورقة في هذا الفرع",
  bad_day: "تقدر تسجّل مبيعات اليوم أو أمس فقط",
};

export async function saveSheet(branch: string, _: FormState, form: FormData): Promise<FormState> {
  await requireCan("sell");
  const lines: [string, number][] = [];
  for (const kind of ["card", "cash", "transfer"]) {
    const { amounts, bad } = parseAmounts(String(form.get(kind) ?? ""));
    if (bad) return { error: `«${bad.slice(0, 20)}» مو مبلغ صحيح. اكتب أرقاماً وبينها مسافة` };
    lines.push(...amounts.map((a): [string, number] => [kind, a]));
  }
  if (!lines.length) return { error: "اكتب مبلغاً واحداً على الأقل" };
  if (lines.length > 100) return { error: "الورقة فيها أكثر من 100 مبلغ. قسّمها على مرتين" };
  const [barber, request] = [String(form.get("barber") ?? ""), String(form.get("request") ?? "")];
  if (!UUID.test(barber)) return { error: "اختر مبيعات مين" };
  if (!UUID.test(request)) return { error: "حدّث الصفحة وحاول مرة ثانية" };
  const { error } = await (await createClient()).rpc("record_sheet", {
    p_branch_id: branch,
    p_barber_id: barber,
    p_day: String(form.get("day") ?? ""),
    p_lines: lines,
    p_request_id: request,
  });
  if (error) {
    if (!MESSAGES[error.message]) logError("record_sheet", error);
    return { error: MESSAGES[error.message] ?? "ما تأكد الحفظ. اضغط مرة ثانية بدون تغيير، وما راح تتكرر" };
  }
  redirect(`/sell/sheet?branch=${branch}&saved=${request}`);
}

const VOID: Record<string, string> = {
  not_allowed: "ما عندك صلاحية الإلغاء. كلّم المالك",
  void_day_passed: "إلغاء مبيعات أمس يحتاج المالك أو المشرف",
  reason_required: "اكتب سبب الإلغاء بكلمات أكثر",
};

export async function voidSheet(branch: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireCan("sell");
  const { error } = await (await createClient()).rpc("void_sheet", { p_id: id, p_reason: String(form.get("reason") ?? "") });
  if (error) {
    if (!VOID[error.message]) logError("void_sheet", error);
    return { error: VOID[error.message] ?? "ما انلغت. حاول مرة ثانية" };
  }
  redirect(`/sell/sheet?branch=${branch}`);
}
