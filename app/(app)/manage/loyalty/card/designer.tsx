"use client";

import { useState } from "react";
import { LoyaltyCard, type ShownCard } from "@/app/loyalty-card";
import { PALETTES } from "@/lib/card-colors";
import { ActionForm } from "../../_ui/form";
import { saveCard } from "../actions";

/** اختيار ألوان البطاقة مع معاينة قبل الحفظ. */
export function Designer({ sample, color: savedColor, accent: savedAccent, children }: { sample: ShownCard; color: string; accent: string; children: React.ReactNode }) {
  const [color, setColor] = useState(savedColor);
  const [accent, setAccent] = useState(savedAccent);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section aria-label="معاينة البطاقة" className="mx-auto w-full max-w-sm">
        <p className="mb-2 text-center text-sm text-muted">معاينة بأرقام للتوضيح</p>
        <LoyaltyCard card={{ ...sample, color, accent }}>{children}</LoyaltyCard>
      </section>
      <div>
        <ActionForm title="ألوان البطاقة" action={saveCard} back="/manage/loyalty">
          <div role="group" aria-label="ألوان جاهزة" className="grid grid-cols-3 gap-2">
            {PALETTES.map(([name, c, a]) => (
              <button
                key={name}
                type="button"
                aria-pressed={c === color && a === accent}
                onClick={() => {
                  setColor(c);
                  setAccent(a);
                }}
                className="grid min-h-16 place-items-center gap-1 rounded-xl border-2 border-line p-2 text-sm font-medium aria-pressed:border-action"
              >
                <span aria-hidden className="flex">
                  <span className="size-7 rounded-s-full border border-line" style={{ background: c }} />
                  <span className="size-7 rounded-e-full border border-line" style={{ background: a }} />
                </span>
                {name}
              </button>
            ))}
          </div>
          <Color label="لون البطاقة" name="color" value={color} onChange={setColor} />
          <Color label="لون الموجة" name="accent" value={accent} onChange={setAccent} />
          <p className="text-sm text-muted">لون الكتابة يتغيّر لحاله عشان تبقى واضحة.</p>
        </ActionForm>
      </div>
    </div>
  );
}

function Color({ label, name, value, onChange }: { label: string; name: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 font-medium">
      {label}
      <input type="color" name={name} value={value} onChange={(e) => onChange(e.target.value)} className="h-12 w-20 rounded-xl border border-line bg-white p-1" />
    </label>
  );
}
