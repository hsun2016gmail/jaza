import "server-only";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase";

export type Subscriber = {
  id: string;
  name: string;
  owner_name: string | null;
  owner_email: string | null;
  branches: number;
  created_at: string;
  trial_last_day: string | null;
  suspended: boolean;
  today: string;
};

export async function getSubscribers(): Promise<Subscriber[]> {
  await requirePlatformAdmin();
  const { data, error } = await (await createClient()).rpc("list_subscribers");
  if (error) throw new Error(`تعذر قراءة المشتركين: ${error.message}`);
  return data as Subscriber[];
}
