import "server-only";
import { cache } from "react";
import { notReady } from "@/app/(app)/accounts/data";
import { requireHq } from "@/lib/auth";
import { sortTickets, type LogLine, type Member, type Subscriber, type SubPayment, type Ticket } from "@/lib/hq";
import type { Plan } from "@/lib/plans";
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
  const [{ data, error }, tickets, plans] = await Promise.all([db.rpc("hq_data"), db.rpc("hq_tickets"), db.rpc("hq_plans"), requireHq()]);
  if (plans.error && !notReady(plans.error)) throw new Error(`تعذر قراءة الباقات: ${plans.error.message}`);
  if (tickets.error && !notReady(tickets.error)) throw new Error(`تعذر قراءة التذاكر: ${tickets.error.message}`);
  if (!error) {
    const hq = data as Omit<Hq, "ready">;
    const planOf = plans.data as Record<string, Plan> | null;
    return { ready: true, ...hq, subscribers: hq.subscribers.map((s) => ({ ...s, plan: planOf?.[s.id] })), tickets: sortTickets((tickets.data as Ticket[] | null) ?? hq.tickets) };
  }
  if (!notReady(error)) throw new Error(`تعذر قراءة بيانات الإدارة: ${error.message}`);
  const old = await db.rpc("list_subscribers");
  if (old.error) throw new Error(`تعذر قراءة المشتركين: ${old.error.message}`);
  return { ready: false, subscribers: old.data as Subscriber[], payments: [], tickets: [], members: [], log: [] };
});
