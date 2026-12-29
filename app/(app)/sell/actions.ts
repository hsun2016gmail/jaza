"use server";

import { STOPPED } from "@/lib/subscription";
import { createClient } from "@/lib/supabase";

const MESSAGES: Record<string, string> = {
  subscription_ended: STOPPED,
  price_changed: "تغيّر السعر الآن. راجع الإجمالي الجديد ثم أتمم البيع",
  barber_unavailable: "هذا الموظف لم يعد متاحاً في الفرع. اختر غيره",
  worker_required: "اختر الموظف. البيع بدون موظف غير مسموح",
  discount_not_allowed: "الخصم أكثر من المسموح لك",
  invalid_discount: "الخصم غير صحيح. راجعه",
  service_unavailable: "بعض اللي اخترته لم يعد متاحاً. راجع القائمة",
  branch_inactive: "هذا الفرع موقوف حالياً",
  not_allowed: "ما عندك صلاحية البيع في هذا الفرع",
  invalid_sale: "بيانات العملية ناقصة. راجعها وحاول مرة ثانية",
};

export type SaleInput = {
  branchId: string;
  barberId: string | null;
  payment: string;
  items: { service_id: string; qty: number; size?: string; extras?: string[] }[];
  total: number;
  discount: number;
  requestId: string;
};
/** stale: بيانات الشاشة قديمة وتحتاج تحديث */
export type SaleResult = { id: string } | { error: string; stale: boolean };

export async function createSale(input: SaleInput): Promise<SaleResult> {
  const db = await createClient();
  // الصلاحية وكل التحقق والحساب داخل create_sale في قاعدة البيانات
  const { data, error } = await db
    .rpc("create_sale", {
      p_branch_id: input.branchId,
      p_barber_id: input.barberId,
      p_payment: input.payment,
      p_items: input.items,
      p_expected_total: input.total,
      p_request_id: input.requestId,
      ...(input.discount ? { p_discount: input.discount } : {}),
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
