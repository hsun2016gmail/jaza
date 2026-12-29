import "server-only";
import { cache } from "react";
import { notReady } from "@/app/(app)/accounts/data";
import { requireHq } from "@/lib/auth";
import type { Marketer, Payout } from "@/lib/hq";
import { createClient } from "@/lib/supabase";

type Marketing = { marketers: Marketer[]; referrals: { org_id: string; marketer_id: string }[]; payouts: Payout[] };

/** null قبل تشغيل ملف المسوّقين. */
export const getMarketing = cache(async (): Promise<Marketing | null> => {
  const db = await createClient();
  const [{ data, error }] = await Promise.all([db.rpc("hq_marketing"), requireHq("marketing")]);
  if (notReady(error)) return null;
  if (error) throw new Error(`تعذر قراءة المسوّقين: ${error.message}`);
  return data as Marketing;
});
