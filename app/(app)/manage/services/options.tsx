"use client";

import { useId, useState } from "react";
import type { Choice } from "@/lib/options";
import { Field } from "../_ui/fields";

type Other = { id: string; name: string; category: string; sizes: Choice[]; extras: Choice[] };
type Row = { key: number; name: string; price: string };

let next = 0;
const toRows = (list: Choice[] = []): Row[] =>
  list.map((c) => ({ key: next++, name: c.name, price: c.price ? String(c.price / 100) : "" }));
const input = "min-h-12 rounded-xl border border-line bg-white px-3 text-base";

/** التصنيف والأنواع والإضافات. */
export function OptionFields({
  category,
  sizes,
  extras,
  others,
  eg,
}: {
  category?: string;
  sizes?: Choice[];
  extras?: Choice[];
  others: Other[];
  /** أمثلة نشاط المنشأة */
  eg: { category: string; sizes: string; extra: string };
}) {
  const [sizeRows, setSizes] = useState(() => toRows(sizes));
  const [extraRows, setExtras] = useState(() => toRows(extras));
  const id = useId();
  const categories = [...new Set(others.map((o) => o.category).filter(Boolean))];
  const sources = others.filter((o) => o.sizes.length || o.extras.length);

  return (
    <>
      <Field label="التصنيف (اختياري)" name="category" defaultValue={category} maxLength={40} list={`${id}-c`} hint={`مثل: ${eg.category}. يرتّب شاشة البيع.`} />
      <datalist id={`${id}-c`}>
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      {sources.length > 0 && (
        <div>
          <label htmlFor={`${id}-copy`} className="font-medium">
            انسخ الأنواع والإضافات من
          </label>
          <select
            id={`${id}-copy`}
            defaultValue=""
            onChange={(e) => {
              const from = sources.find((o) => o.id === e.target.value);
              if (!from) return;
              setSizes(toRows(from.sizes));
              setExtras(toRows(from.extras));
            }}
            className={`mt-1 w-full ${input}`}
          >
            <option value="">بدون نسخ</option>
            {sources.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <Rows title="الأنواع" item="النوع" name="sizes" add="أضف نوعاً" hint={`مثل: ${eg.sizes}. الكاشير يختار واحداً. اترك الزيادة فاضية للسعر الأساسي.`} rows={sizeRows} set={setSizes} max={10} />
      <Rows title="الإضافات" item="الإضافة" name="extras" add="أضف إضافة" hint={`مثل: ${eg.extra}. الكاشير يختار أي عدد.`} rows={extraRows} set={setExtras} max={20} />
    </>
  );
}

function Rows({
  title,
  item,
  name,
  add,
  hint,
  rows,
  set,
  max,
}: {
  title: string;
  item: string;
  name: string;
  add: string;
  hint: string;
  rows: Row[];
  set: (rows: Row[]) => void;
  max: number;
}) {
  const edit = (key: number, change: Partial<Row>) => set(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));
  return (
    <fieldset className="flex min-w-0 flex-col gap-2 rounded-xl border border-line p-3">
      <legend className="px-1 font-medium">{title}</legend>
      <p className="text-sm text-muted">{hint}</p>
      {rows.map((r, i) => (
        <div key={r.key} className="flex gap-2">
          <input
            aria-label={`${item} ${i + 1}`}
            name={`${name}-name`}
            autoComplete="off"
            maxLength={40}
            value={r.name}
            onChange={(e) => edit(r.key, { name: e.target.value })}
            className={`min-w-0 flex-1 ${input}`}
          />
          <input
            aria-label={`زيادة ${item} ${i + 1} بالريال`}
            name={`${name}-price`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="+ ريال"
            value={r.price}
            onChange={(e) => edit(r.key, { price: e.target.value })}
            className={`w-22 ${input}`}
          />
          <button
            type="button"
            aria-label={`احذف ${item} ${i + 1}`}
            onClick={() => set(rows.filter((x) => x.key !== r.key))}
            className="min-h-12 px-2 text-xl text-red-700"
          >
            ×
          </button>
        </div>
      ))}
      {rows.length < max && (
        <button
          type="button"
          onClick={() => set([...rows, { key: next++, name: "", price: "" }])}
          className="min-h-11 self-start rounded-xl border border-line px-4 font-medium text-action"
        >
          {add}
        </button>
      )}
    </fieldset>
  );
}
