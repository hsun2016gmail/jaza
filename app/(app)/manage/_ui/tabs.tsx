"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SECTIONS } from "./sections";

export function Tabs() {
  const path = usePathname();
  return (
    <nav aria-label="الإدارة" className="grid grid-cols-4 gap-1 rounded-2xl border border-line bg-white p-1">
      {SECTIONS.map(({ href, name }) => (
        <Link
          key={href}
          href={href}
          aria-current={path.startsWith(href) ? "page" : undefined}
          className="grid min-h-11 place-items-center rounded-xl text-sm font-medium text-muted aria-[current]:bg-action aria-[current]:text-white"
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
