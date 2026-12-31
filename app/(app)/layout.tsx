import type { Viewport } from "next";
import Link from "next/link";
import { wordsOf } from "@/lib/activity";
import { isPlatformAdmin, requireMe } from "@/lib/auth";
import { addDays, businessDay, formatDay } from "@/lib/day";
import { hasFeature } from "@/lib/plans";
import { can, jobOf, PERMISSIONS, type Permission } from "@/lib/permissions";
import { sellingStopped, STOPPED } from "@/lib/subscription";
import { SUPPORT_WHATSAPP } from "@/lib/contact";
import { whatsappLink } from "@/lib/whatsapp";
import { Logo } from "../logo";
import { ShopLogo } from "../shop-logo";
import { LogoutButton } from "../logout-button";
import { Icon } from "./icons";
import { Menu, MenuButton } from "./menu";
import { Nav } from "./nav";
import { WatchErrors } from "./watch-errors";

export const viewport: Viewport = { themeColor: "#241b15", viewportFit: "cover" };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [me, admin] = await Promise.all([requireMe(), isPlatformAdmin()]);
  const owner = me.role === "owner";
  const menu = {
    admin,
    items: wordsOf(me.org).items,
    prep: wordsOf(me.org).orders || !!me.org.prep_on,
  };
  // الموظف ما عنده قائمة، فالمهام والدعم أزرار جنب الخروج
  const help = (
    <>
    {me.org.debts_staff !== undefined && (
      <Link href="/tasks" aria-label="المهام" className="grid size-11 place-items-center rounded-xl border border-current">
        <Icon name="task" className="size-5" />
      </Link>
    )}
    <Link href="/support" aria-label="الدعم والمشاكل" className="grid size-11 place-items-center rounded-xl border border-current">
      <Icon name="help" className="size-5" />
    </Link>
    </>
  );
  return (
    <div className="lg:grid lg:grid-cols-[232px_minmax(0,1fr)] print:block">
      <header className="bg-ink text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto print:hidden">
        <div className="flex items-center gap-3 px-4 py-3 lg:px-5 lg:py-5">
          {owner && <MenuButton title={me.org.name} {...menu} />}
          <Link href="/home" aria-label="جازة">
            {me.org.logo_id ? <ShopLogo id={me.org.logo_id} className="size-12 rounded-2xl bg-white p-1" /> : <Logo />}
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{me.org.name}</p>
            <p className="truncate text-sm text-[#d8c9bf]">
              {me.name}، {me.role === "owner" ? "المالك" : `${jobOf(me)} ${me.branch.name}`}
            </p>
          </div>
          <div className="shrink-0 lg:hidden">
            {owner ? (
              <Link href="/sell" className="flex min-h-11 items-center gap-2 rounded-xl bg-action px-3 font-bold">
                <Icon name="sell" className="size-5" />
                بيع
              </Link>
            ) : (
              <span className="flex gap-2">
                {help}
                <LogoutButton />
              </span>
            )}
          </div>
        </div>
        {owner ? (
          <div className="hidden lg:block">
            <Menu {...menu} />
          </div>
        ) : (
          <Nav allowed={(Object.keys(PERMISSIONS) as Permission[]).filter((p) => can(me, p) && (p !== "prep" || me.org.prep_on) && (p !== "stock" || hasFeature(me.org, "stock")))} attend={!me.permissions?.length || (me.branch.lat != null && hasFeature(me.org, "attendance"))} debts={!!me.org.debts_staff} />
        )}
        <div className="mt-auto hidden gap-2 p-5 lg:flex">
          {!owner && help}
          <LogoutButton />
        </div>
      </header>
      <WatchErrors />
      <div className="min-w-0">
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
          me.org.trial_last_day &&
          (!me.org.subscribed || addDays(businessDay(new Date(), me.org.timezone, me.org.day_start_hour), 7) >= me.org.trial_last_day) && (
            <p role="status" className="border-b border-line bg-white px-4 py-2 text-center text-sm print:hidden">
              {me.org.subscribed ? "اشتراكك قارب ينتهي" : "تجربة مجانية"}، آخر يوم: {formatDay(me.org.trial_last_day)}.{" "}
              <Link href="/#plans" className="font-medium text-action underline">
                شوف الباقات
              </Link>
            </p>
          )
        )}
        <main className="mx-auto max-w-6xl px-4 py-5 lg:px-8 lg:py-7 print:p-0">{children}</main>
      </div>
    </div>
  );
}
