import "server-only";
import type { DashboardSale, SoldItem } from "@/lib/dashboard";
import { createClient } from "@/lib/supabase";

const PAGE = 1000; // حد Supabase لكل طلب

type Page = { data: unknown[] | null; count: number | null; error: { message: string } | null };

/** أول صفحة تعطي العدد، والباقي ينقرأ معاً. */
export async function all<T>(page: (from: number, to: number) => PromiseLike<Page>): Promise<T[]> {
  const first = await page(0, PAGE - 1);
  const more = Math.max(0, Math.ceil((first.count ?? 0) / PAGE) - 1);
  const rest = await Promise.all(Array.from({ length: more }, (_, i) => page((i + 1) * PAGE, (i + 2) * PAGE - 1)));
  return [first, ...rest].flatMap(({ data, error }) => {
    if (error) throw new Error(`تعذر قراءة اللوحة: ${error.message}`);
    return data as T[];
  });
}

export async function readSince(day: string) {
  const db = await createClient();
  return all<DashboardSale>((from, to) =>
    db
      .from("sales")
      .select("branch_id, branch_name, barber_id, barber_name, payment, total, created_at, business_day, voided_at", { count: "exact" })
      .gte("business_day", day)
      .order("branch_id")
      .order("receipt_no")
      .range(from, to),
  );
}

export async function readItems(day: string) {
  const db = await createClient();
  return all<SoldItem>((from, to) =>
    db
      .from("sale_items")
      .select("service_name, qty, price, sale:sales!inner(business_day, voided_at)", { count: "exact" })
      .gte("sale.business_day", day)
      .is("sale.voided_at", null)
      .order("sale_id")
      .order("service_id")
      .order("price")
      .order("qty")
      .range(from, to),
  );
}

/** وش جاهز في المنشأة ووش لسه ما انستخدم. الأعمدة اللي ما انضافت بعد ترجع undefined. */
export async function readSetup() {
  const db = await createClient();
  const [branches, services, barbers, pay] = await Promise.all([
    db.from("branches").select("*").eq("active", true).order("name"),
    db.from("services").select("*").eq("active", true),
    db.from("barbers").select("id").eq("active", true).limit(1),
    db.from("barber_pay").select("barber_id").limit(1),
  ]);
  const error = branches.error ?? services.error ?? barbers.error;
  if (error) throw new Error(`تعذر قراءة المنشأة: ${error.message}`);
  return {
    branches: branches.data as { id: string; name: string; camera_name?: string }[],
    services: services.data as { category?: string; sizes?: unknown[]; extras?: unknown[] }[],
    hasWorkers: barbers.data!.length > 0,
    hasPay: pay.error ? true : pay.data.length > 0,
  };
}

/** تذاكر دعم وصلها رد وما انقفلت. صفر قبل تشغيل ملف التذاكر. */
export async function readReplies() {
  const { count } = await (await createClient()).from("support_tickets").select("id", { count: "exact", head: true }).eq("answered", true).eq("closed", false);
  return count ?? 0;
}
