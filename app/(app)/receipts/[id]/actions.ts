"use server";

import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { createClient } from "@/lib/supabase";

const MESSAGES: Record<string, string> = {
  reason_required: "اكتب سبب الإلغاء، من 3 إلى 300 حرف",
  void_day_passed: "انتهى يوم هذه العملية. المالك فقط يقدر يلغيها",
  sale_not_found: "العملية غير موجودة أو ليست من فرعك",
  not_allowed: "ما عندك صلاحية الإلغاء",
};

export async function voidSale(
  id: string,
  _: { error: string },
  form: FormData,
): Promise<{ error: string }> {
  await requireMe();
  const db = await createClient();
  // الصلاحية والسبب والمهلة تتحقق داخل void_sale في قاعدة البيانات
  const { error } = await db.rpc("void_sale", {
    p_sale_id: id,
    p_reason: String(form.get("reason") ?? ""),
  });
  // إذا كانت ملغاة من قبل نعرض الإيصال، وفيه من ألغاها ومتى
  if (error && error.message !== "already_voided") {
    const known = MESSAGES[error.message];
    if (!known) console.error("void_sale failed", error.code, error.message);
    return { error: known ?? "ما تأكد الإلغاء. تأكد من الإنترنت وحاول مرة ثانية" };
  }
  redirect(`/receipts/${id}`);
}
