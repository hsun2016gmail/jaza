import "server-only";
import { all } from "@/app/(app)/home/data";
import { notReady } from "@/app/(app)/accounts/data";
import type { MonthReport } from "@/lib/accounts";
import type { DashboardSale } from "@/lib/dashboard";
import { createClient } from "@/lib/supabase";
import type { AiExpense } from "./insights";
import type { Range } from "./period";

/*
 * قراءة بيانات جازة الفعلية باسم المستخدم نفسه: RLS تحدد منشأته وفرعه، فما يقدر أي سؤال يوصل لغيرها.
 * null = الجزء هذا ما تجهّز في قاعدة البيانات.
 */

export async function salesIn({ from, to }: Range) {
  const db = await createClient();
  return all<DashboardSale>((a, b) =>
    db
      .from("sales")
      .select("branch_id, branch_name, barber_id, barber_name, payment, total, created_at, business_day, voided_at", { count: "exact" })
      .gte("business_day", from)
      .lte("business_day", to)
      .order("branch_id")
      .order("receipt_no")
      .range(a, b),
  );
}

export async function expensesIn({ from, to }: Range): Promise<(AiExpense & { branch: { name: string } })[]> {
  const db = await createClient();
  return all((a, b) =>
    db
      .from("expenses")
      .select("branch_id, category, amount, business_day, branch:branches(name)", { count: "exact" })
      .is("voided_at", null)
      .gte("business_day", from)
      .lte("business_day", to)
      .order("id")
      .range(a, b),
  );
}

export async function monthReport(month: string): Promise<MonthReport | null> {
  const { data, error } = await (await createClient()).rpc("month_report", { p_month: `${month}-01` });
  if (notReady(error)) return null;
  if (error) throw new Error(`تعذر قراءة حساب الشهر: ${error.message}`);
  return data as MonthReport;
}

export async function activeBranches() {
  const { data, error } = await (await createClient()).from("branches").select("id, name").eq("active", true).order("name");
  if (error) throw new Error(`تعذر قراءة الفروع: ${error.message}`);
  return data as { id: string; name: string }[];
}
