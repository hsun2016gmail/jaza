"use client";

import { useState } from "react";
import { Field, Select } from "../_ui/fields";

export type Kind = "off" | "stamps" | "points";
const KINDS: [Kind, string, string][] = [
  ["off", "متوقف", "ما يظهر للكاشير."],
  ["stamps", "أختام بعدد الزيارات", "كل عملية ختم، ولما تكتمل الأختام له مكافأة وحدة."],
  ["points", "نقاط حسب المبلغ", "كل ما دفع أكثر كسب نقاطاً أكثر، ويختار من عدة مكافآت."],
];
const MONTHS: [string, string][] = [["0", "ما تنتهي"], ["3", "3 شهور"], ["6", "6 شهور"], ["12", "سنة"], ["24", "سنتين"]];

export function LoyaltyFields({
  kind,
  every,
  reward,
  value,
  example,
  per,
  months,
}: {
  kind: Kind;
  every?: number;
  reward?: string;
  value?: number;
  /** مثال مكافأة من نشاط المنشأة */
  example: string;
  /** ناقصة لين يتشغّل ملف النقاط، ووقتها ما يظهر خيار النقاط */
  per?: number;
  months?: number;
}) {
  const [chosen, setChosen] = useState(kind);
  return (
    <>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-medium">نوع البرنامج</legend>
        {KINDS.filter(([k]) => k !== "points" || per !== undefined).map(([k, name, text]) => (
          <label key={k} className="flex min-h-12 items-start gap-3 rounded-xl border border-line p-3 has-checked:border-action">
            <input type="radio" name="kind" value={k} checked={chosen === k} onChange={() => setChosen(k)} className="mt-1 size-5 shrink-0 accent-action" />
            <span>
              <span className="block font-medium">{name}</span>
              <span className="block text-sm text-muted">{text}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {chosen !== kind && kind !== "off" && (
        <p role="status" className="rounded-xl border border-line p-3 text-sm leading-6">
          {chosen === "off"
            ? "يتوقف الكسب والاستبدال، ويبقى رصيد العملاء محفوظاً لين تشغّله."
            : "رصيد العملاء الحالي يبقى محفوظاً ولا يتحوّل للنظام الجديد. لو رجعت لهذا النظام يرجع معه."}
        </p>
      )}
      {chosen === "stamps" && (
        <>
          <Field label="كم عملية للمكافأة؟" name="every" inputMode="numeric" defaultValue={every || 9} hint="9 يعني العملية العاشرة عليها المكافأة." />
          <Field label="اسم المكافأة (اختياري)" name="reward" maxLength={60} defaultValue={reward} hint={`يظهر للعميل في بطاقته، مثل: ${example}.`} />
          <Field
            label="قيمة المكافأة بالريال"
            name="value"
            inputMode="decimal"
            defaultValue={value ? value / 100 : ""}
            hint="ينخصم من الفاتورة حتى هذا المبلغ. لو تبغاها مجانية اكتب سعر أغلى شي تعطيه."
          />
        </>
      )}
      {chosen === "points" && (
        <>
          <Field label="كل كم ريال = نقطة؟" name="per" inputMode="decimal" defaultValue={per ? per / 100 : 10} hint="10 يعني فاتورة 45 ريال عليها 4 نقاط. تنحسب على المدفوع بعد الخصم." />
          <Select label="متى تنتهي النقاط؟" name="months" defaultValue={String(months ?? 0)} options={MONTHS} hint="من يوم كسبها. تغييرها يسري على النقاط الجديدة فقط." />
        </>
      )}
    </>
  );
}
