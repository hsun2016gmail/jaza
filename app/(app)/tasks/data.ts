import "server-only";
import { notReady } from "../accounts/data";
import { addDays, businessDay } from "@/lib/day";
import { createClient } from "@/lib/supabase";

export type Task = {
  id: string;
  title: string;
  details: string;
  due_day: string | null;
  assignee: string | null;
  assignee_name: string;
  done_at: string | null;
  done_by_name: string | null;
  branch: { name: string } | null;
};

/** المفتوحة كلها، والمنجزة آخر 7 أيام. RLS تعطي الموظف مهامه فقط. null قبل تشغيل ملف المهام. */
export async function readTasks(): Promise<Task[] | null> {
  const since = `${addDays(businessDay(new Date(), "Asia/Riyadh", 5), -7)}T00:00:00Z`;
  const { data, error } = await (await createClient())
    .from("tasks")
    .select("id, title, details, due_day, assignee, assignee_name, done_at, done_by_name, branch:branches(name)")
    .is("cancelled_at", null)
    .or(`done_at.is.null,done_at.gte.${since}`)
    .order("due_day", { nullsFirst: false })
    .order("created_at")
    .limit(500);
  if (notReady(error)) return null;
  if (error) throw new Error(`تعذر قراءة المهام: ${error.message}`);
  return data as unknown as Task[];
}

export const whoOf = (t: Task) => (t.assignee_name || (t.branch ? `فريق ${t.branch.name}` : "كل الموظفين"));
