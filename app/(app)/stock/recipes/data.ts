import "server-only";
import { createClient } from "@/lib/supabase";

export type RecipeLine = { service_id: string; choice: string; item_id: string; qty: number };

export async function readRecipes(service?: string) {
  const db = await createClient();
  const all: RecipeLine[] = [];
  for (;;) {
    let query = db.from("service_recipes").select("service_id, choice, item_id, qty", { count: "exact" });
    if (service) query = query.eq("service_id", service);
    const { data, error, count } = await query.order("service_id").order("choice").order("item_id").range(all.length, all.length + 999);
    if (error) throw new Error(`تعذر قراءة المكونات: ${error.message}`);
    all.push(...(data as RecipeLine[]));
    if (data.length === 0 || all.length >= (count ?? 0)) return all;
  }
}
