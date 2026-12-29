"use server";

import type { Card } from "@/lib/loyalty";
import { STOPPED } from "@/lib/subscription";
import { createClient } from "@/lib/supabase";

const MESSAGES: Record<string, string> = {
  subscription_ended: STOPPED,
  price_changed: "تغيّر السعر الآن. راجع الإجمالي الجديد ثم أتمم البيع",
  barber_unavailable: "هذا الموظف لم يعد متاحاً في الفرع. اختر غيره",
  reward_unavailable: "رصيد العميل ما يكفي للمكافأة الآن",
  loyalty_off: "نظام الولاء توقف. شيل رقم العميل وأتمم البيع",
  invalid_customer: "بيانات العميل غير صحيحة. راجع الجوال",
  discount_permission: "ما عندك صلاحية الخصم. شيل الخصم أو كلّم المالك",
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
  customer?: { phone: string; name: string; redeem: boolean; reward?: string };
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
      ...(input.customer ? { p_customer: input.customer } : {}),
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

/** بطاقة العميل برقمه. null = عميل جديد، و undefined = ما قدرنا نقرأ. */
export async function findCustomer(phone: string): Promise<Card | null | undefined> {
  const { data, error } = await (await createClient()).rpc("customer_card", { p_phone: phone });
  if (!error) return data as Card | null;
  console.error("customer_card failed", error.code, error.message);
}
