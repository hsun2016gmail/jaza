"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Nav({ owner }: { owner: boolean }) {
  const path = usePathname();
  const links: { href: string; name: string; sections?: string[] }[] = [
    { href: "/sell", name: "البيع" },
    { href: "/receipts", name: "الإيصالات" },
    { href: "/report", name: "التقرير" },
    ...(owner
      ? [
          { href: "/accounts", sections: ["/accounts", "/expenses"], name: "الحسابات" },
          { href: "/manage/services", sections: ["/manage", "/subscribers"], name: "الإدارة" },
        ]
      : [{ href: "/expenses", name: "المصاريف" }]),
  ];
  return (
    <nav aria-label="القائمة الرئيسية" className="mx-auto flex max-w-5xl sm:px-2">
      {links.map(({ href, name, sections = [href] }) => (
        <Link
          key={href}
          href={href}
          aria-current={sections.some((s) => path.startsWith(s)) ? "page" : undefined}
          className="grid min-h-12 flex-auto place-items-center border-b-3 px-1 border-transparent font-medium text-[15px] text-muted aria-[current]:border-brand aria-[current]:text-action sm:flex-none sm:px-8 sm:text-base"
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
