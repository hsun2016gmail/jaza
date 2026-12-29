"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SECTIONS } from "./sections";

export function Tabs({ admin, items }: { admin: boolean; items: string }) {
  const path = usePathname();
  return (
    <nav aria-label="الإدارة" className="flex gap-1 rounded-2xl border border-line bg-white p-1">
      {[...SECTIONS, ...(admin ? [{ href: "/subscribers", name: "المشتركون" }] : [])].map(({ href, name }) => (
        <Link
          key={href}
          href={href}
          aria-current={path.startsWith(href) ? "page" : undefined}
          className="grid min-h-11 flex-auto place-items-center rounded-xl px-1 text-sm font-medium text-muted aria-[current]:bg-action aria-[current]:text-white"
        >
          {href === "/manage/services" ? items : name}
        </Link>
      ))}
    </nav>
  );
}
