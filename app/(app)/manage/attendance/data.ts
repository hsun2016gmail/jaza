import "server-only";
import type { Employee } from "@/lib/attendance";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase";
import { notReady } from "../../accounts/data";

/** null إذا ملف الحضور ما تشغّل في قاعدة البيانات. */
export async function getAttendance(month: string, user?: string): Promise<Employee[] | null> {
  const db = await createClient();
  const [{ data, error }] = await Promise.all([db.rpc("attendance_month", { p_month: `${month}-01`, ...(user && { p_user: user }) }), requireOwner()]);
  if (notReady(error)) return null;
  if (error) throw new Error(`تعذر قراءة الحضور: ${error.message}`);
  return data as Employee[];
}
