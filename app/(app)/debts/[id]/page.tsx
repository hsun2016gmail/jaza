import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDay } from "@/lib/day";
import { formatPrice } from "@/lib/money";
import { createClient } from "@/lib/supabase";
import { whatsappLink } from "@/lib/whatsapp";
import { Confirm } from "../../accounts/_ui/confirm";
import { today } from "../../accounts/data";
import { ActionForm } from "../../manage/_ui/form";
import { addEntry, voidEntry } from "../actions";
import { readDebts, requireDebts } from "../data";
import { EntryFields } from "../fields";

export const metadata: Metadata = { title: "حساب العميل" };

type Entry = {
  id: string;
  kind: "debt" | "payment";
  amount: number;
  note: string;
  business_day: string;
  due_day: string | null;
  created_by: string;
  created_by_name: string;
  voided_at: string | null;
  voided_by_name: string | null;
  void_reason: string | null;
};
const link = "grid min-h-12 place-items-center rounded-xl border border-line bg-white px-4 text-center font-medium text-action";

export default async function DebtorPage({ params, searchParams }: PageProps<"/debts/[id]">) {
  const [{ id }, { add }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await createClient();
  const [me, all, { data, error }] = await Promise.all([
    requireDebts(),
    readDebts(),
    db
      .from("debt_entries")
      .select("id, kind, amount, note, business_day, due_day, created_by, created_by_name, voided_at, voided_by_name, void_reason")
      .eq("debtor_id", id)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);
  const d = all?.find((x) => x.id === id);
  if (!d) notFound();
  if (error) throw new Error(`تعذر قراءة حساب العميل: ${error.message}`);
  const entries = data as Entry[];
  const owner = me.role === "owner";
  const back = `/debts/${id}`;
  if (add === "debt" || (add === "payment" && d.balance > 0))
    return (
      <ActionForm title={add === "debt" ? `دين جديد على ${d.name}` : `سداد من ${d.name}`} action={addEntry.bind(null, id, add)} back={back}>
        <p className="leading-7 text-muted">الباقي عليه الآن: {formatPrice(d.balance)}</p>
        <EntryFields owner={owner} due={add === "debt"} max={add === "payment" ? d.balance : undefined} />
      </ActionForm>
    );
  const now = today();
  return (
    <>
      <Link href="/debts" className="inline-grid min-h-11 place-items-center font-medium text-action underline">
        ديون العملاء
      </Link>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold break-words">{d.name}</h1>
          <p className="text-muted">
            {d.phone && <bdi dir="ltr">+{d.phone}</bdi>}
            {d.phone && "، "}
            {d.branch}
          </p>
        </div>
        <Link href={`${back}/edit`} className="grid min-h-11 shrink-0 place-items-center font-medium text-action underline">
          عدّل بياناته
        </Link>
      </div>
      <div className="mt-3 rounded-2xl border border-action bg-white p-4">
        <p className="text-muted">الباقي عليه</p>
        <p className="text-3xl font-bold">{formatPrice(d.balance)}</p>
        {d.late > 0 && <p className="mt-1 font-bold text-red-700">فات موعد {formatPrice(d.late)}</p>}
      </div>
      <div className="mt-3 grid gap-2 sm:flex">
        {d.balance > 0 && (
          <Link href={`${back}?add=payment`} className="grid min-h-12 place-items-center rounded-xl bg-action px-5 font-bold text-white">
            سجّل سداداً
          </Link>
        )}
        <Link href={`${back}?add=debt`} className={link}>
          أضف ديناً
        </Link>
        {d.phone && d.balance > 0 && (
          <a href={whatsappLink(`السلام عليكم ${d.name}، نذكّرك أن الباقي عليك في ${me.org.name} هو ${formatPrice(d.balance)}. شكراً لك.`, d.phone)} target="_blank" rel="noopener noreferrer" className={link}>
            ذكّره بالواتساب
          </a>
        )}
      </div>
      <h2 className="mt-5 font-bold">الحركات</h2>
      <ul className="mt-2 grid items-start gap-2 sm:grid-cols-2">
        {entries.map((e) => (
          <li key={e.id} className="rounded-2xl border border-line bg-white p-4">
            <p className={`flex justify-between gap-3 font-bold ${e.voided_at ? "text-muted line-through" : ""}`}>
              <span>{e.kind === "debt" ? "دين" : "سداد"}</span>
              <span className={e.kind === "payment" && !e.voided_at ? "text-green-800" : ""}>{formatPrice(e.amount)}</span>
            </p>
            {e.note && <p className="break-words">{e.note}</p>}
            <p className="text-sm text-muted">
              {formatDay(e.business_day)}، {e.created_by_name}
            </p>
            {e.due_day && !e.voided_at && <p className="text-sm text-muted">موعد السداد: {formatDay(e.due_day)}</p>}
            {e.voided_at ? (
              <p className="text-sm break-words text-red-700">
                ملغي: {e.void_reason} ({e.voided_by_name})
              </p>
            ) : (
              (owner || (e.created_by === me.userId && e.business_day === now)) && (
                <Confirm reason label="إلغاء" text="يبقى مكتوباً مع السبب واسمك، وما ينحسب." submit="أكد الإلغاء" action={voidEntry.bind(null, e.id, id)} />
              )
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
