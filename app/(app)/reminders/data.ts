import "server-only";
import { createClient } from "@/lib/supabase";
import { notReady } from "../accounts/data";

export const REPEATS = { "": "مرة وحدة", day: "كل يوم", week: "كل أسبوع", month: "كل شهر" } as const;
export type Reminder = { id: string; text: string; repeat: keyof typeof REPEATS; next_at: string | null; due_at: string | null };

/** تذكيرات المستخدم المفتوحة. null قبل تشغيل ملف المهام. */
export async function readReminders(): Promise<Reminder[] | null> {
  const { data, error } = await (await createClient()).from("reminders").select("id, text, repeat, next_at, due_at").is("closed_at", null).order("next_at");
  if (notReady(error)) return null;
  if (error) throw new Error(`تعذر قراءة التذكيرات: ${error.message}`);
  return data as Reminder[];
}
/** حان وقته، سواء وصل إشعاره أو لا */
export const isDue = (r: Reminder, now = Date.now()) => !!r.due_at || (!!r.next_at && Date.parse(r.next_at) <= now);
