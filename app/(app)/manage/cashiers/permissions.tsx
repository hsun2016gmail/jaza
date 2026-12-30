"use client";

import { useState } from "react";
import { CUSTOM, jobOf, JOBS, PERMISSIONS, type Permission } from "@/lib/permissions";

const HINTS: Partial<Record<Permission, string>> = {
  discount: "بحد أقصى الخصم اللي تحدده في إعدادات المنشأة.",
  report: "بدونها يشوف عملياته هو في يومه فقط.",
};

/** الدور يعبّي الصلاحيات، وتقدر تغيّر أي وحدة منها. */
export function Permissions({ value, hidden, attendance }: { value: string[]; /** تشغّل ملف الحضور، فينفع حساب للحضور فقط */ attendance: boolean; /** ما تشغّل ملفها في قاعدة البيانات بعد */ hidden: Permission[] }) {
  const [chosen, setChosen] = useState(value);
  const known = (p: string) => !(hidden as string[]).includes(p);
  const job = jobOf({ permissions: chosen });
  return (
    <fieldset className="rounded-xl border border-line p-3">
      <legend className="px-1 font-medium">الدور والصلاحيات</legend>
      <input type="hidden" name="permissions" value="1" />
      {attendance && <input type="hidden" name="attendance" value="1" />}
      {chosen.map((p) => (
        <input key={p} type="hidden" name={`can_${p}`} value="1" />
      ))}
      <div className="grid grid-cols-2 gap-2">
        {JOBS.filter((j) => (!j.permissions.length && attendance) || j.permissions.some(known)).map((j) => (
          <button
            key={j.name}
            type="button"
            aria-pressed={job === j.name}
            onClick={() => setChosen(j.permissions.filter(known))}
            className="min-h-12 rounded-xl border border-line px-2 font-medium aria-pressed:border-action aria-pressed:bg-action aria-pressed:text-white"
          >
            {j.name}
          </button>
        ))}
      </div>
      {job === CUSTOM && <p className="mt-2 text-sm text-muted">صلاحيات خاصة لهذا الموظف.</p>}
      <div className="mt-2">
        {(Object.keys(PERMISSIONS) as Permission[]).filter(known).map((p) => (
          <label key={p} className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              checked={chosen.includes(p)}
              onChange={(e) => setChosen(e.target.checked ? [...chosen, p] : chosen.filter((x) => x !== p))}
              className="size-5 shrink-0 accent-action"
            />
            <span>
              {PERMISSIONS[p]}
              {HINTS[p] && <span className="block text-sm text-muted">{HINTS[p]}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
