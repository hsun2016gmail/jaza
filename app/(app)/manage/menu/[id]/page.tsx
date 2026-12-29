import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { origin } from "@/lib/origin";
import { Qr } from "../../../../qr";
import { ShopLogo } from "../../../../shop-logo";
import { PrintButton } from "../../../receipts/[id]/print-button";
import { getBranches, pick } from "../../data";

/** ورقة الباركود للطاولات والواجهة. */
export default async function MenuPoster({ params }: PageProps<"/manage/menu/[id]">) {
  const [{ id }, { org }, branches, site] = await Promise.all([params, requireOwner(), getBranches(), origin()]);
  const branch = pick(branches, id);
  if (!org.menu_on || !branch.active) notFound();
  return (
    <div className="mx-auto max-w-md">
      <article className="rounded-2xl border border-line bg-white p-6 text-center print:border-0">
        {org.logo_id && <ShopLogo id={org.logo_id} className="mx-auto mb-3 max-h-28 max-w-48" />}
        <h1 className="text-2xl font-bold break-words">{org.name}</h1>
        <p className="break-words text-muted">{branch.name}</p>
        <Qr text={`${site}/m/${branch.menu_id}`} label="باركود المنيو" className="mx-auto mt-3 w-full max-w-72" />
        <p className="text-xl font-bold">صوّر الباركود وشوف المنيو</p>
      </article>
      <div className="mt-4 grid print:hidden">
        <PrintButton />
      </div>
    </div>
  );
}
