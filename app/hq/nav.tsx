"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { HqPermission } from "@/lib/hq";
import { Icon, type IconName } from "../(app)/icons";

export function HqNav({ owner, permissions }: { owner: boolean; permissions: HqPermission[] }) {
  const path = usePathname();
  const links: { href: string; name: string; icon: IconName }[] = [
    { href: "/hq", name: "اللوحة", icon: "home" },
    { href: "/hq/subscribers", name: "المشتركون", icon: "people" },
    ...(permissions.includes("support") ? [{ href: "/hq/issues", name: "المشاكل", icon: "help" as const }] : []),
    ...(permissions.includes("marketing") ? [{ href: "/hq/marketers", name: "المسوّقون", icon: "report" as const }] : []),
    ...(owner
      ? [
          { href: "/hq/team", name: "الفريق", icon: "badge" as const },
          { href: "/hq/log", name: "السجل", icon: "receipt" as const },
        ]
      : []),
  ];
  return (
    <nav aria-label="قائمة الإدارة" className="flex px-1 pb-1.5 lg:flex-col lg:gap-1 lg:p-3">
      {links.map(({ href, name, icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={(href === "/hq" ? path === href : path.startsWith(href)) ? "page" : undefined}
          className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium text-[#d8c9bf] aria-[current]:bg-action aria-[current]:text-white lg:min-h-12 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-base"
        >
          <Icon name={icon} />
          {name}
        </Link>
      ))}
    </nav>
  );
}
