import Link from "next/link";
import { wordsOf } from "@/lib/activity";
import { isPlatformAdmin, requireOwner } from "@/lib/auth";
import { SUPPORT_WHATSAPP } from "@/lib/contact";
import { whatsappLink } from "@/lib/whatsapp";
import { Tabs } from "./_ui/tabs";

export default async function ManageLayout({ children }: { children: React.ReactNode }) {
  const [me, admin] = await Promise.all([requireOwner(), isPlatformAdmin()]);
  return (
    <>
      <Tabs admin={admin} items={wordsOf(me.org).items} />
      <div className="mt-2 flex flex-wrap justify-between gap-x-4 text-sm font-medium text-action">
        <Link href="/manage/settings" className="grid min-h-11 place-items-center px-1">
          إعدادات المنشأة: النشاط والخصم
        </Link>
        <Link href="/manage/shop" className="grid min-h-11 place-items-center px-1">
          الشعار وبيانات المحل
        </Link>
        <Link href="/manage/loyalty" className="grid min-h-11 place-items-center px-1">
          العملاء والولاء
        </Link>
        <a
          href={whatsappLink(`السلام عليكم، أحتاج مساعدة في كاشير جازة. المنشأة: ${me.org.name}`, SUPPORT_WHATSAPP)}
          target="_blank"
          rel="noopener noreferrer"
          className="grid min-h-11 place-items-center px-1"
        >
          الدعم بالواتساب
        </a>
      </div>
      <div className="mt-2">{children}</div>
    </>
  );
}
