"use client";

import { useState } from "react";
import { Select } from "@/app/(app)/manage/_ui/fields";
import { formatPrice } from "@/lib/money";
import { planPrice, PLANS, type Plan } from "@/lib/plans";

/** الباقة والمدة، والمبلغ المتوقع منهما. المبلغ الفعلي يكتبه الموظف، فالخصم قراره. */
export function PlanAndMonths({ plan: current, branches, hint }: { /** ناقصة قبل ملف الباقات */ plan?: Plan; branches: number; hint: string }) {
  const [plan, setPlan] = useState(current);
  const [months, setMonths] = useState("1");
  const count = Math.max(1, branches);
  return (
    <>
      {plan && (
        <Select
          label="الباقة"
          name="plan"
          value={plan}
          onChange={(e) => setPlan(e.target.value as Plan)}
          options={Object.entries(PLANS).map(([id, p]) => [id, `${p.name}، ${formatPrice(p.price)} لكل فرع`] as const)}
          hint="النزول إلى الأساسية يوقف عنده التحضير والبيجر والولاء والمخزون. بياناتها تبقى، ويشغّلها من جديد إذا ترقّى."
        />
      )}
      <Select
        label="مدة الاشتراك"
        name="months"
        value={months}
        onChange={(e) => setMonths(e.target.value)}
        options={[["1", "شهر"], ["3", "3 شهور"], ["6", "6 شهور"], ["12", "سنة"]]}
        hint={hint}
      />
      {plan && (
        <p role="status" className="rounded-xl bg-page p-3">
          السعر حسب الباقة: <strong>{formatPrice(planPrice(plan, count, +months))}</strong>
          <span className="block text-sm text-muted">
            عدد الفروع: {count}
            {months === "12" && "، والسنة فيها شهرين مجاناً"}
          </span>
        </p>
      )}
    </>
  );
}
