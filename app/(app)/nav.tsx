"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Nav({ owner, admin }: { owner: boolean; admin: boolean }) {
  const path = usePathname();
  const links: { href: string; name: string; section?: string }[] = [
    { href: "/sell", name: "البيع" },
    { href: "/receipts", name: "الإيصالات" },
    { href: "/report", name: "التقرير" },
    ...(owner ? [{ href: "/manage/services", section: "/manage", name: "الإدارة" }] : []),
    ...(admin ? [{ href: "/subscribers", name: "المشتركون" }] : []),
  ];
  return (
    <nav aria-label="القائمة الرئيسية" className="mx-auto flex max-w-5xl sm:px-2">
      {links.map(({ href, name, section = href }) => (
        <Link
          key={href}
          href={href}
          aria-current={path.startsWith(section) ? "page" : undefined}
          className="grid min-h-12 flex-auto place-items-center border-b-3 px-1 border-transparent font-medium text-[15px] text-muted aria-[current]:border-brand aria-[current]:text-action sm:flex-none sm:px-8 sm:text-base"
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
