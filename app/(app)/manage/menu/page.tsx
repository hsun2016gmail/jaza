import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { origin } from "@/lib/origin";
import { whatsappLink } from "@/lib/whatsapp";
import { Notice, NotReady } from "../../accounts/_ui/parts";
import { ActionForm } from "../_ui/form";
import { saveMenu } from "../actions";
import { getBranches } from "../data";

export const metadata: Metadata = { title: "المنيو" };

export default async function MenuSettings() {
  const [{ org }, branches, site] = await Promise.all([requireOwner(), getBranches(), origin()]);
  if (org.menu_on === undefined) return <NotReady />;
  const active = branches.filter((b) => b.active);
  const button = "grid min-h-11 place-items-center rounded-xl border border-line px-4 font-medium text-action";
  return (
    <>
      <ActionForm key={String(org.menu_on)} title="المنيو الرقمي" action={saveMenu} back="/manage/services">
        <p className="leading-7 text-muted">
          العميل يصوّر الباركود ويشوف قائمتك بالصور وأسعار الفرع. أي تعديل على الأسعار أو الصور يظهر له مباشرة. المنيو للعرض فقط، والطلب عند الكاشير.
        </p>
        <label className="flex min-h-11 items-center gap-3 font-medium">
          <input type="checkbox" name="on" defaultChecked={org.menu_on} className="size-5 accent-action" />
          تفعيل المنيو
        </label>
      </ActionForm>
      {org.menu_on && active.length === 0 && <Notice>أضف فرعاً عشان يطلع له رابط.</Notice>}
      {org.menu_on && (
        <ul className="mx-auto mt-4 grid max-w-md gap-3">
          {active.map((b) => {
            const link = `${site}/m/${b.menu_id}`;
            return (
              <li key={b.id} className="rounded-2xl border border-line bg-white p-4">
                <p className="font-bold break-words">{b.name}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a href={`/m/${b.menu_id}`} target="_blank" className={button}>
                    افتح المنيو
                  </a>
                  <Link href={`/manage/menu/${b.id}`} className={button}>
                    الباركود للطباعة
                  </Link>
                  <a href={whatsappLink(`منيو ${org.name}، ${b.name}: ${link}`)} target="_blank" rel="noopener noreferrer" className={button}>
                    إرسال بالواتساب
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
