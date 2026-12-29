"use client";

import { useState } from "react";
import { UNITS, type Unit } from "@/lib/stock";
import { Field, Select } from "../manage/_ui/fields";

const input = "min-h-12 min-w-0 rounded-xl border border-line bg-white px-3 text-base";

/** كمية ومعها جرام أو كيلو. الحبة ما لها وحدة كبيرة. */
export function QtyInput({ label, name, unit, hint, value }: { label: string; name: string; unit: Unit; hint?: string; value?: number }) {
  const { name: small, big } = UNITS[unit];
  const inBig = !!big && (value ? value >= 1000 && value % 10 === 0 : true);
  return (
    <div>
      <label htmlFor={`qty-${name}`} className="font-medium">
        {label}
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id={`qty-${name}`}
          name={name}
          inputMode="decimal"
          autoComplete="off"
          defaultValue={value ? value / (inBig ? 1000 : 1) : ""}
          className={`flex-1 ${input}`}
        />
        {big ? (
          <select name="scale" aria-label="الوحدة" defaultValue={inBig ? "1000" : "1"} className={input}>
            <option value="1000">{big}</option>
            <option value="1">{small}</option>
          </select>
        ) : (
          <span className="grid min-h-12 place-items-center px-2 text-muted">{small}</span>
        )}
      </div>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}

const LOW_HINT = "ننبهك لما توصل كمية أي فرع لهذا الحد. اتركه فاضي للتنبيه لما يخلص.";

export function NewItemFields({ eg }: { /** أمثلة نشاط المنشأة */ eg: string }) {
  const [unit, setUnit] = useState<Unit>("piece");
  return (
    <>
      <Field label="اسم الصنف" name="name" maxLength={100} hint={`مثل: ${eg}.`} />
      <Select
        label="ينقاس بـ"
        name="unit"
        value={unit}
        onChange={(e) => setUnit(e.target.value as Unit)}
        options={[
          ["piece", "حبة"],
          ["g", "وزن (جرام وكيلو)"],
          ["ml", "سائل (مل ولتر)"],
        ]}
        hint="ما تتغيّر بعد الحفظ."
      />
      <QtyInput key={unit} label="حد التنبيه (اختياري)" name="low" unit={unit} hint={LOW_HINT} />
    </>
  );
}

export function EditItemFields({ name, unit, low }: { name: string; unit: Unit; low: number }) {
  return (
    <>
      <Field label="اسم الصنف" name="name" maxLength={100} defaultValue={name} />
      <QtyInput label="حد التنبيه (اختياري)" name="low" unit={unit} value={low} hint={LOW_HINT} />
    </>
  );
}

const MOVES = { receive: "استلام", waste: "تالف", count: "جرد", transfer: "نقل" } as const;
type Move = keyof typeof MOVES;
const LABELS: Record<Move, [string, string]> = {
  receive: ["الكمية اللي وصلت", "تنضاف على الموجود."],
  waste: ["الكمية التالفة", "تنقص من الموجود."],
  count: ["الكمية الموجودة فعلاً", "عدّها واكتبها، ونصحح الرقم لحاله."],
  transfer: ["الكمية المنقولة", "تنقص من فرع وتزيد في الثاني."],
};

export function MoveFields({ unit, branches, canTransfer }: { unit: Unit; branches: { id: string; name: string }[]; canTransfer: boolean }) {
  const [kind, setKind] = useState<Move>("receive");
  const [from, setFrom] = useState(branches.length === 1 ? branches[0].id : "");
  const options = (list: typeof branches): [string, string][] => [["", "اختر الفرع"], ...list.map((b) => [b.id, b.name] as [string, string])];
  const kinds = (Object.keys(MOVES) as Move[]).filter((k) => k !== "transfer" || canTransfer);
  return (
    <>
      <input type="hidden" name="kind" value={kind} />
      <div role="group" aria-label="نوع الحركة" className="flex gap-2">
        {kinds.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className="min-h-12 flex-1 rounded-xl border border-line px-1 font-medium aria-pressed:border-action aria-pressed:bg-action aria-pressed:text-white"
          >
            {MOVES[k]}
          </button>
        ))}
      </div>
      {branches.length === 1 ? (
        <input type="hidden" name="branch" value={branches[0].id} />
      ) : (
        <Select label={kind === "transfer" ? "من فرع" : "الفرع"} name="branch" value={from} onChange={(e) => setFrom(e.target.value)} options={options(branches)} />
      )}
      {kind === "transfer" && <Select label="إلى فرع" name="to" defaultValue="" options={options(branches.filter((b) => b.id !== from))} />}
      <QtyInput label={LABELS[kind][0]} name="qty" unit={unit} hint={LABELS[kind][1]} />
      <Field label={kind === "waste" ? "السبب" : "ملاحظة (اختياري)"} name="note" maxLength={200} hint={kind === "receive" ? "مثل اسم المورد أو رقم الفاتورة." : undefined} />
    </>
  );
}
