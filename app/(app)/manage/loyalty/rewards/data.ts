import "server-only";
import { createClient } from "@/lib/supabase";
import type { Reward } from "@/lib/loyalty";

/** مكافآت المنشأة. null قبل تشغيل ملف النقاط. */
export async function readRewards(): Promise<(Reward & { active: boolean })[] | null> {
  const { data, error } = await (await createClient()).from("loyalty_rewards").select("id, name, points, value, active").order("points").order("name");
  if (error?.code === "PGRST205") return null;
  if (error) throw new Error(`تعذر قراءة المكافآت: ${error.message}`);
  return data;
}
