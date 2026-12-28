"use server";

import { requireMe } from "@/lib/auth";
import { STOPPED } from "@/lib/subscription";
import { createClient } from "@/lib/supabase";

const MESSAGES: Record<string, string> = {
  subscription_ended: STOPPED,
  price_changed: "تغيّر السعر الآن. راجع الإجمالي الجديد ثم أتمم البيع",
  barber_unavailable: "هذا الحلاق لم يعد متاحاً في الفرع. اختر غيره",
  service_unavailable: "فيه خدمة لم تعد متاحة. راجع الخدمات",
  branch_inactive: "هذا الفرع موقوف حالياً",
  not_allowed: "ما عندك صلاحية البيع في هذا الفرع",
  invalid_sale: "بيانات العملية ناقصة. راجعها وحاول مرة ثانية",
};

export type SaleInput = {
  branchId: string;
  barberId: string;
  payment: string;
  items: { service_id: string; qty: number }[];
  total: number;
  requestId: string;
};
/** stale: بيانات الشاشة قديمة وتحتاج تحديث */
export type SaleResult = { id: string } | { error: string; stale: boolean };

export async function createSale(input: SaleInput): Promise<SaleResult> {
  await requireMe();
  const db = await createClient();
  // كل التحقق والحساب داخل create_sale في قاعدة البيانات
  const { data, error } = await db
    .rpc("create_sale", {
      p_branch_id: input.branchId,
      p_barber_id: input.barberId,
      p_payment: input.payment,
      p_items: input.items,
      p_expected_total: input.total,
      p_request_id: input.requestId,
    })
    .single<{ id: string }>();
  if (!error) return { id: data.id };

  const known = MESSAGES[error.message];
  if (!known) console.error("create_sale failed", error.code, error.message);
  return {
    error: known ?? "ما تأكد حفظ العملية. اضغط «إتمام البيع» مرة ثانية بدون تغيير، وما راح تتكرر",
    stale: !!known,
  };
}
