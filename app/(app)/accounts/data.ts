import "server-only";
import { isMonth, type MonthReport } from "@/lib/accounts";
import { requireOwner } from "@/lib/auth";
import { businessDay } from "@/lib/day";
import { createClient } from "@/lib/supabase";

/** الجدول أو الدالة غير موجودة: ملف الحسابات ما تشغّل بعد في قاعدة البيانات. */
export const notReady = (error: { code: string } | null) => !!error && ["PGRST202", "PGRST205"].includes(error.code);

export const today = () => businessDay(new Date(), "Asia/Riyadh", 5);
export const monthParam = (value: unknown) => (isMonth(value) && value <= today().slice(0, 7) ? value : today().slice(0, 7));

/** null إذا الشاشة ما تجهزت في قاعدة البيانات. */
export async function getMonth(month: string): Promise<MonthReport | null> {
  const db = await createClient();
  const [{ data, error }] = await Promise.all([db.rpc("month_report", { p_month: `${month}-01` }), requireOwner()]);
  if (notReady(error)) return null;
  if (error) throw new Error(`تعذر قراءة حساب الشهر: ${error.message}`);
  return data as MonthReport;
}
