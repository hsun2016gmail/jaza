import Link from "next/link";
import { isPlatformAdmin, requireMe } from "@/lib/auth";
import { formatDay } from "@/lib/day";
import { sellingStopped, STOPPED } from "@/lib/subscription";
import { SUPPORT_WHATSAPP } from "@/lib/contact";
import { whatsappLink } from "@/lib/whatsapp";
import { Logo } from "../logo";
import { LogoutButton } from "../logout-button";
import { Nav } from "./nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [me, admin] = await Promise.all([requireMe(), isPlatformAdmin()]);
  return (
    <>
      <header className="border-b border-line bg-white print:hidden">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link href="/" aria-label="الرئيسية">
            <Logo />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{me.org.name}</p>
            <p className="truncate text-sm text-muted">
              {me.name}، {me.role === "owner" ? "المالك" : `كاشير ${me.branch.name}`}
            </p>
          </div>
          <LogoutButton />
        </div>
        <Nav owner={me.role === "owner"} admin={admin} />
      </header>
      {sellingStopped(me.org) ? (
        <div role="status" className="bg-red-700 px-4 py-3 text-center font-medium text-white print:hidden">
          {STOPPED}.
          {me.role === "owner" && (
            <a
              href={whatsappLink(`السلام عليكم، أبغى أفعّل اشتراك ${me.org.name} في كاشير جازة`, SUPPORT_WHATSAPP)}
              target="_blank"
              rel="noopener noreferrer"
              className="mx-auto mt-2 grid min-h-11 w-fit place-items-center rounded-xl bg-white px-5 font-bold text-red-700"
            >
              فعّل اشتراكك بالواتساب
            </a>
          )}
        </div>
      ) : (
        me.role === "owner" &&
        me.org.trial_last_day && (
          <p role="status" className="border-b border-line bg-white px-4 py-2 text-center text-sm print:hidden">
            تجربة مجانية، آخر يوم: {formatDay(me.org.trial_last_day)}
          </p>
        )
      )}
      <main className="mx-auto max-w-5xl px-4 py-5 print:p-0">{children}</main>
    </>
  );
}
