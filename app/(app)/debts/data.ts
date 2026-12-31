import "server-only";
import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { can, homeOf } from "@/lib/permissions";
import { createClient } from "@/lib/supabase";
import { notReady } from "../accounts/data";

export type Debtor = { id: string; name: string; phone: string | null; branch: string; balance: number; /** فات موعده */ late: number; last_day: string | null };

/** العملاء وأرصدتهم. RLS تحدد المنشأة والفرع. null قبل تشغيل ملف الديون. */
export async function readDebts(): Promise<Debtor[] | null> {
  const { data, error } = await (await createClient()).rpc("debt_list");
  if (notReady(error)) return null;
  if (error) throw new Error(`تعذر قراءة الديون: ${error.message}`);
  return data as Debtor[];
}

/** المالك دائماً، والكاشير إذا فعّلها المالك. */
export async function requireDebts() {
  const me = await requireMe();
  if (me.role !== "owner" && !(me.org.debts_staff && can(me, "sell"))) redirect(homeOf(me));
  return me;
}
