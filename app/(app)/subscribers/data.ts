import "server-only";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase";

export type Subscriber = {
  id: string;
  name: string;
  // تظهر بعد تشغيل ملف 20261228200000_signup.sql
  owner_id?: string | null;
  phone?: string | null;
  owner_name: string | null;
  owner_email: string | null;
  branches: number;
  created_at: string;
  trial_last_day: string | null;
  suspended: boolean;
  today: string;
};

export async function getSubscribers(): Promise<Subscriber[]> {
  const db = await createClient();
  const [{ data, error }] = await Promise.all([db.rpc("list_subscribers"), requirePlatformAdmin()]);
  if (error) throw new Error(`تعذر قراءة المشتركين: ${error.message}`);
  return data as Subscriber[];
}
