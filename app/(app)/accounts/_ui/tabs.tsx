"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SECTIONS = [
  { href: "/accounts", name: "الشهر" },
  { href: "/expenses", name: "المصاريف" },
  { href: "/accounts/wages", name: "الرواتب" },
  { href: "/accounts/fixed", name: "الإيجار" },
];

export function AccountTabs() {
  const path = usePathname();
  return (
    <nav aria-label="الحسابات" className="mb-5 grid grid-cols-4 gap-1 rounded-2xl border border-line bg-white p-1">
      {SECTIONS.map(({ href, name }) => (
        <Link
          key={href}
          href={href}
          aria-current={(href === "/accounts" ? path === href : path.startsWith(href)) ? "page" : undefined}
          className="grid min-h-11 place-items-center rounded-xl text-sm font-medium text-muted aria-[current]:bg-action aria-[current]:text-white"
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
