"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Nav({ owner }: { owner: boolean }) {
  const path = usePathname();
  const links = [
    { href: "/sell", name: "البيع" },
    { href: "/receipts", name: "الإيصالات" },
    { href: "/report", name: "التقرير" },
    ...(owner ? [{ href: "/manage", name: "الإدارة" }] : []),
  ];
  return (
    <nav aria-label="القائمة الرئيسية" className="mx-auto flex max-w-5xl px-2">
      {links.map(({ href, name }) => (
        <Link
          key={href}
          href={href}
          aria-current={path.startsWith(href) ? "page" : undefined}
          className="grid min-h-12 flex-1 place-items-center border-b-3 border-transparent font-medium text-muted aria-[current]:border-brand aria-[current]:text-action sm:flex-none sm:px-8"
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
