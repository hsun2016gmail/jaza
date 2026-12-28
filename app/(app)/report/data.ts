import "server-only";
import type { ReportSale } from "@/lib/report";
import { createClient } from "@/lib/supabase";

/** Supabase يحدد عدد الأسطر لكل طلب، فنقرأ لين تخلص عشان ما ينقص الإجمالي. */
export async function readSales(day: string) {
  const db = await createClient();
  const sales: ReportSale[] = [];
  for (;;) {
    const { data, error, count } = await db
      .from("sales")
      .select(
        "id, branch_id, branch_name, receipt_no, barber_id, barber_name, payment, total, created_at, voided_at, voided_by_name, void_reason",
        { count: "exact" },
      )
      .eq("business_day", day)
      .order("branch_id")
      .order("receipt_no") // رقم الإيصال يزيد دائماً، فبيع جديد أثناء القراءة ما يزيح الأسطر داخل فرعه
      .range(sales.length, sales.length + 999)
      .overrideTypes<ReportSale[], { merge: false }>();
    if (error) throw new Error(`تعذر قراءة العمليات: ${error.message}`);
    sales.push(...data);
    if (data.length === 0 || sales.length >= (count ?? Infinity)) return sales;
  }
}
