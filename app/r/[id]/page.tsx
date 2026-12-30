import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import { Paper } from "../../receipt-paper";

export const metadata: Metadata = { title: "إيصالك", robots: { index: false }, referrer: "no-referrer" };

/** نسخة الإيصال للعميل من الباركود، بدون دخول. */
export default async function PublicReceipt({ params }: PageProps<"/r/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const db = await createClient();
  const [{ data, error }, pager] = await Promise.all([db.rpc("public_receipt", { p_id: id }), db.rpc("receipt_pager", { p_id: id })]);
  if (error) throw new Error(`تعذر قراءة الإيصال: ${error.message}`);
  if (!data) notFound();
  return (
    <main className="mx-auto max-w-md px-4 py-6">
      {pager.data && !data.sale.voided_at && (
        <Link href={`/t/${pager.data}`} className="mb-4 grid min-h-13 place-items-center rounded-xl bg-action font-bold text-white print:hidden">
          تابع طلبك
        </Link>
      )}
      <Paper org={data.org} sale={data.sale} />
    </main>
  );
}
