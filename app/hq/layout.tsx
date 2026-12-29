import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { requireHq, isPlatformAdmin } from "@/lib/auth";
import { LogoutButton } from "../logout-button";
import { Logo } from "../logo";
import { HqNav } from "./nav";

export const metadata: Metadata = { title: "JAZA HQ" };
export const viewport: Viewport = { themeColor: "#241b15", viewportFit: "cover" };

/** إدارة شركة جازة. مستقلة عن شاشات المنشآت، ولكل قسم صلاحيته. */
export default async function HqLayout({ children }: { children: React.ReactNode }) {
  const [me, hasShop] = await Promise.all([requireHq(), isPlatformAdmin()]);
  return (
    <div className="lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <header className="min-w-0 bg-ink text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto">
        <div className="flex items-center gap-3 px-4 py-3 lg:flex-wrap lg:px-5 lg:py-5">
          <Logo />
          <div className="min-w-0 flex-1">
            <p className="font-bold">JAZA HQ</p>
            <p className="truncate text-sm text-[#d8c9bf]">{me.owner ? "إدارة الشركة" : `${me.name}، فريق جازة`}</p>
          </div>
          {hasShop ? (
            <Link href="/home" className="grid min-h-11 shrink-0 place-items-center rounded-xl border border-white/30 px-3 text-sm font-medium lg:w-full">
              محلي
            </Link>
          ) : (
            <LogoutButton />
          )}
        </div>
        <HqNav owner={me.owner} permissions={me.permissions} />
      </header>
      <main className="mx-auto w-full max-w-6xl min-w-0 px-4 py-5 lg:px-8 lg:py-7">{children}</main>
    </div>
  );
}
