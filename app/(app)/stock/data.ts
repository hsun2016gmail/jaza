import "server-only";
import { createClient } from "@/lib/supabase";
import type { StockItem } from "@/lib/stock";
import { notReady } from "../accounts/data";

/** أصناف المخزون بكمياتها في الفروع المسموحة. null قبل تشغيل ملف المخزون. */
export async function readStock(): Promise<StockItem[] | null> {
  const db = await createClient();
  const all: StockItem[] = [];
  for (;;) {
    const { data, error, count } = await db
      .from("stock_items")
      .select("id, name, unit, low_level, active, photo_id, levels:stock_levels(branch_id, qty)", { count: "exact" })
      .order("active", { ascending: false })
      .order("name")
      .range(all.length, all.length + 999)
      .overrideTypes<StockItem[], { merge: false }>();
    if (notReady(error)) return null;
    if (error) throw new Error(`تعذر قراءة المخزون: ${error.message}`);
    all.push(...data);
    if (data.length === 0 || all.length >= (count ?? 0)) return all;
  }
}

/** الفروع المفعّلة. قاعدة البيانات ترجع للموظف فرعه فقط. */
export async function readBranches() {
  const { data, error } = await (await createClient()).from("branches").select("id, name").eq("active", true).order("name");
  if (error) throw new Error(`تعذر قراءة الفروع: ${error.message}`);
  return data as { id: string; name: string }[];
}
