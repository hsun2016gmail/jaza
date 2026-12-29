import "server-only";
import { cache } from "react";
import { notReady } from "@/app/(app)/accounts/data";
import { requireHq } from "@/lib/auth";
import type { LogLine, Member, Subscriber, SubPayment, Ticket } from "@/lib/hq";
import { createClient } from "@/lib/supabase";

type Hq = {
  /** هل تشغّل ملف JAZA HQ؟ */
  ready: boolean;
  subscribers: Subscriber[];
  payments: SubPayment[];
  tickets: Ticket[];
  members: Member[];
  log: LogLine[];
};

/** بيانات الإدارة. قاعدة البيانات ترجع لكل موظف اللي تسمح به صلاحياته. */
export const getHq = cache(async (): Promise<Hq> => {
  const db = await createClient();
  const [{ data, error }] = await Promise.all([db.rpc("hq_data"), requireHq()]);
  if (!error) return { ready: true, ...(data as Omit<Hq, "ready">) };
  if (!notReady(error)) throw new Error(`تعذر قراءة بيانات الإدارة: ${error.message}`);
  const old = await db.rpc("list_subscribers");
  if (old.error) throw new Error(`تعذر قراءة المشتركين: ${old.error.message}`);
  return { ready: false, subscribers: old.data as Subscriber[], payments: [], tickets: [], members: [], log: [] };
});
