"use client";

import { useState } from "react";
import { UNITS, type Unit } from "@/lib/stock";
import type { RecipeLine } from "../data";

type Item = { id: string; name: string; unit: Unit };
type Row = { key: number; choice: string; item: string; qty: string; sign: "+" | "-" };

let next = 0;
const input = "min-h-12 min-w-0 rounded-xl border border-line bg-white px-2 text-base";

/** الأساس لكل بيعة، وفوقه فرق كل نوع وإضافة. */
export function RecipeFields({
  items,
  sizes,
  extras,
  lines,
  eg,
  cafe,
}: {
  items: Item[];
  sizes: string[];
  extras: string[];
  lines: RecipeLine[];
  /** مثال كميات من نشاط المنشأة */
  eg: string;
  cafe: boolean;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    lines.map((l) => ({ key: next++, choice: l.choice, item: l.item_id, qty: String(Math.abs(l.qty)), sign: l.qty < 0 ? "-" : "+" })),
  );
  const edit = (key: number, change: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const choices = [...new Set([...sizes, ...extras])];

  const group = (choice: string) => {
    const title = choice || "الأساس (مع كل بيعة)";
    return (
      <fieldset key={choice} className="flex min-w-0 flex-col gap-2 rounded-xl border border-line p-3">
        <legend className="px-1 font-medium break-words">{title}</legend>
        {rows
          .filter((r) => r.choice === choice)
          .map((r, i) => (
            <div key={r.key} className="flex items-center gap-1.5">
              <input type="hidden" name="choice" value={choice} />
              {choice ? (
                <select
                  name="sign"
                  aria-label={`${title}: يزيد أو ينقص ${i + 1}`}
                  value={r.sign}
                  onChange={(e) => edit(r.key, { sign: e.target.value as Row["sign"] })}
                  className={input}
                >
                  <option value="+">يزيد</option>
                  <option value="-">ينقص</option>
                </select>
              ) : (
                <input type="hidden" name="sign" value="+" />
              )}
              <select
                name="item"
                aria-label={`${title}: الصنف ${i + 1}`}
                value={r.item}
                onChange={(e) => edit(r.key, { item: e.target.value })}
                className={`w-0 flex-1 ${input}`}
              >
                <option value="">اختر الصنف</option>
                {items.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} ({UNITS[x.unit].name})
                  </option>
                ))}
              </select>
              <input
                name="qty"
                aria-label={`${title}: الكمية ${i + 1}`}
                inputMode="decimal"
                autoComplete="off"
                placeholder="الكمية"
                value={r.qty}
                onChange={(e) => edit(r.key, { qty: e.target.value })}
                className={`w-17 ${input}`}
              />
              <button
                type="button"
                aria-label={`${title}: احذف الصنف ${i + 1}`}
                onClick={() => setRows(rows.filter((x) => x.key !== r.key))}
                className="min-h-12 px-1.5 text-xl text-red-700"
              >
                ×
              </button>
            </div>
          ))}
        <button
          type="button"
          aria-label={`${title}: أضف صنفاً`}
          onClick={() => setRows([...rows, { key: next++, choice, item: "", qty: "", sign: "+" }])}
          className="min-h-11 self-start rounded-xl border border-line px-4 font-medium text-action"
        >
          أضف صنفاً
        </button>
      </fieldset>
    );
  };

  return (
    <>
      <p className="text-sm leading-6 text-muted">الكمية بالجرام أو المل أو الحبة، مثل: {eg}.</p>
      {group("")}
      {choices.length > 0 && (
        <p className="text-sm leading-6 text-muted">
          هنا الفرق عن الأساس فقط: وش يزيد أو ينقص مع كل اختيار.
          {cafe && " مثل: «كبير» يزيد حليب 100. و«حليب شوفان» يزيد شوفان 200 وينقص حليب 200."} إذا غيّرت اسم نوع أو إضافة، ارجع
          وحدد مكوناته من جديد.
        </p>
      )}
      {choices.map(group)}
    </>
  );
}
