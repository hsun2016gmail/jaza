"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LogoutButton } from "../logout-button";
import { Icon, type IconName } from "./icons";

type Page = { href: string; name: string };
type Entry = { name: string; icon: IconName } & ({ href: string } | { pages: Page[] });
type Props = { items: string; /** شاشة التحضير لأنشطة الطلبات */ prep: boolean; admin: boolean };

const entriesOf = ({ items, prep, admin }: Props): Entry[] => [
  { name: "الرئيسية", icon: "home", href: "/home" },
  { name: "JAZA AI", icon: "spark", href: "/ai" },
  { name: "البيع", icon: "sell", href: "/sell" },
  { name: "الإيصالات", icon: "receipt", href: "/receipts" },
  ...(prep ? [{ name: "شاشة التحضير", icon: "cup" as const, href: "/prep" }] : []),
  {
    name: "التقارير",
    icon: "report",
    pages: [
      { href: "/report", name: "التقرير اليومي" },
      { href: "/report/review", name: "قائمة المراجعة" },
      { href: "/accounts", name: "صافي الشهر" },
    ],
  },
  { name: items, icon: "box", href: "/manage/services" },
  { name: "المنيو", icon: "qr", href: "/manage/menu" },
  {
    name: "المخزون",
    icon: "stock",
    pages: [
      { href: "/stock", name: "الأصناف والكميات" },
      { href: "/stock/recipes", name: `مكونات ${items}` },
    ],
  },
  {
    name: "المصاريف والرواتب",
    icon: "wallet",
    pages: [
      { href: "/expenses", name: "المصاريف" },
      { href: "/accounts/wages", name: "الرواتب والنسب" },
      { href: "/accounts/fixed", name: "الإيجار والثابت" },
    ],
  },
  { name: "ديون العملاء", icon: "debt", href: "/debts" },
  {
    name: "المهام والتذكيرات",
    icon: "task",
    pages: [
      { href: "/tasks", name: "المهام" },
      { href: "/reminders", name: "التذكيرات" },
      { href: "/ai/log", name: "سجل العمليات" },
    ],
  },
  {
    name: "الموظفون",
    icon: "badge",
    pages: [
      { href: "/manage/barbers", name: "العمال" },
      { href: "/manage/cashiers", name: "الفريق والصلاحيات" },
    ],
  },
  { name: "البصمة والحضور", icon: "clock", href: "/manage/attendance" },
  { name: "العملاء والولاء", icon: "people", href: "/manage/loyalty" },
  {
    name: "الإعدادات",
    icon: "manage",
    pages: [
      { href: "/manage/branches", name: "الفروع" },
      { href: "/manage/shop", name: "الشعار وبيانات المحل" },
      { href: "/manage/settings", name: "النشاط والخصم" },
    ],
  },
  ...(admin ? [{ name: "إدارة جازة HQ", icon: "badge" as const, href: "/hq" }] : []),
  { name: "الدعم والمشاكل", icon: "help", href: "/support" },
];

const row =
  "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-start font-medium text-[#e9ded6] aria-[current]:bg-action aria-[current]:text-white";

/** قائمة المالك: أقسام تنفتح وتنقفل، وقسم الصفحة الحالية مفتوح. */
export function Menu({ onNavigate, ...props }: Props & { onNavigate?: () => void }) {
  const path = usePathname();
  const entries = entriesOf(props);
  const pagesOf = (e: Entry) => ("pages" in e ? e.pages : [e]);
  // أطول رابط يطابق الصفحة، فقائمة المراجعة ما تعلّم على التقرير اليومي معها
  const current = entries
    .flatMap(pagesOf)
    .filter((p) => path === p.href || path.startsWith(`${p.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  return (
    <nav aria-label="القائمة الرئيسية" className="p-3">
      <div className="grid gap-1">
        {entries.map((e) => {
          if (!("pages" in e)) {
            return (
              <div key={e.name}>
                <Link
                  href={e.href}
                  aria-current={e.href === current ? "page" : undefined}
                  onClick={onNavigate}
                  className={row}
                >
                  <Icon name={e.icon} />
                  {e.name}
                </Link>
              </div>
            );
          }
          const open = toggled[e.name] ?? e.pages.some((p) => p.href === current);
          return (
            <div key={e.name}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setToggled({ ...toggled, [e.name]: !open })}
                className={row}
              >
                <Icon name={e.icon} />
                <span className="flex-1">{e.name}</span>
                <Icon name="down" className={`size-5 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
              </button>
              {open && (
                <div className="my-1 ms-6 grid gap-1 border-s border-[#4a3a30] ps-3">
                  {e.pages.map((p) => (
                    <div key={p.href}>
                      <Link
                        href={p.href}
                        aria-current={p.href === current ? "page" : undefined}
                        onClick={onNavigate}
                        className={`${row} min-h-11`}
                      >
                        {p.name}
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </nav>
  );
}

/** زر القائمة في الجوال. dialog يتكفل بحبس التركيز وزر الرجوع Esc. */
export function MenuButton({ title, ...props }: Props & { title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="القائمة"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="-ms-2 grid size-12 shrink-0 place-items-center rounded-xl lg:hidden"
      >
        <Icon name="menu" className="size-7" />
      </button>
      {open && <Drawer title={title} {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function Drawer({ title, onClose, ...props }: Props & { title: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const close = () => dialog.current?.close();
  return (
    <dialog
      ref={dialog}
      aria-label="القائمة"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()}
      className="drawer m-0 h-dvh max-h-none w-[min(20rem,86vw)] max-w-none overflow-y-auto overscroll-contain bg-ink text-white backdrop:bg-black/50 lg:hidden"
    >
      <div className="flex min-h-full flex-col pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center gap-2 border-b border-[#4a3a30] p-3 ps-6">
          <p className="min-w-0 flex-1 truncate font-bold">{title}</p>
          <button type="button" aria-label="إغلاق القائمة" onClick={close} className="grid size-11 place-items-center rounded-xl">
            <Icon name="close" />
          </button>
        </div>
        <Menu {...props} onNavigate={close} />
        <div className="mt-auto p-5">
          <LogoutButton />
        </div>
      </div>
    </dialog>
  );
}
