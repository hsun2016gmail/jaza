import Link from "next/link";
import { Photo } from "../../../photo";

export type Row = { id: string; title: string; note?: string; side?: string; active: boolean; photo?: string | null };

export function List({
  title,
  href,
  add,
  empty,
  rows,
}: {
  title: string;
  href: string;
  /** بدونها ما يظهر زر الإضافة */
  add?: string;
  empty: string;
  rows: Row[];
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{title}</h1>
        {add && <Link
          href={`${href}/new`}
          className="grid min-h-11 place-items-center rounded-xl bg-action px-4 font-bold text-white"
        >
          {add}
        </Link>}
      </div>
      {rows.length === 0 && (
        <p className="mt-4 rounded-2xl border border-line bg-white p-4 text-muted">{empty}</p>
      )}
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {rows.map((row) => (
          <li key={row.id}>
            <Link
              href={`${href}/${row.id}`}
              prefetch={false} // القائمة طويلة، وتجهيز كل سطر مسبقاً يثقل الخادم
              className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
            >
              {row.photo && <Photo id={row.photo} className="size-14 shrink-0 rounded-xl" />}
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">{row.title}</span>
                {row.note && <span className="block text-sm text-muted">{row.note}</span>}
              </span>
              <span className="shrink-0 text-end">
                {row.side && <span className="block font-bold">{row.side}</span>}
                {!row.active && <span className="text-sm font-medium text-red-700">موقوف</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
