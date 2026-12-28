import Link from "next/link";
import { requireMe } from "@/lib/auth";
import { Logo } from "../logo";
import { LogoutButton } from "../logout-button";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  return (
    <>
      <header className="border-b border-line bg-white">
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
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </>
  );
}
