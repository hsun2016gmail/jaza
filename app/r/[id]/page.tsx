import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import { Paper } from "../../receipt-paper";

export const metadata: Metadata = { title: "إيصالك", robots: { index: false }, referrer: "no-referrer" };

/** نسخة الإيصال للعميل من الباركود، بدون دخول. */
export default async function PublicReceipt({ params }: PageProps<"/r/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { data, error } = await (await createClient()).rpc("public_receipt", { p_id: id });
  if (error) throw new Error(`تعذر قراءة الإيصال: ${error.message}`);
  if (!data) notFound();
  return (
    <main className="mx-auto max-w-md px-4 py-6">
      <Paper org={data.org} sale={data.sale} />
    </main>
  );
}
