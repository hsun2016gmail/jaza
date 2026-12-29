"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Permission } from "@/lib/permissions";
import { Icon, type IconName } from "./icons";

export function Nav({ owner, allowed }: { owner: boolean; allowed: Permission[] }) {
  const path = usePathname();
  const may = (p: Permission) => allowed.includes(p);
  const links: { href: string; name: string; icon: IconName; sections?: string[] }[] = [
    ...(owner ? [{ href: "/home", name: "الرئيسية", icon: "home" as const }] : []),
    ...(may("sell") ? [{ href: "/sell", name: "البيع", icon: "sell" as const }] : []),
    ...(may("sell") || may("report") ? [{ href: "/receipts", name: "الإيصالات", icon: "receipt" as const }] : []),
    ...(may("report") ? [{ href: "/report", name: "التقرير", icon: "report" as const }] : []),
    ...(owner
      ? [
          { href: "/accounts", sections: ["/accounts", "/expenses"], name: "الحسابات", icon: "wallet" as const },
          { href: "/manage/services", sections: ["/manage", "/subscribers"], name: "الإدارة", icon: "manage" as const },
        ]
      : may("expenses")
        ? [{ href: "/expenses", name: "المصاريف", icon: "wallet" as const }]
        : []),
  ];
  return (
    <nav aria-label="القائمة الرئيسية" className="flex px-1 pb-1.5 lg:flex-col lg:gap-1 lg:p-3">
      {links.map(({ href, name, icon, sections = [href] }) => (
        <Link
          key={href}
          href={href}
          aria-current={sections.some((s) => path.startsWith(s)) ? "page" : undefined}
          className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium text-[#d8c9bf] aria-[current]:bg-action aria-[current]:text-white lg:min-h-12 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-base"
        >
          <Icon name={icon} />
          {name}
        </Link>
      ))}
    </nav>
  );
}
