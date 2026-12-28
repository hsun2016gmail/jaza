"use client";

import { useRouter } from "next/navigation";

export function DayPicker({ day, max, path = "/report" }: { day: string; max: string; path?: string }) {
  const router = useRouter();
  return (
    <input
      type="date"
      aria-label="تاريخ التقرير"
      defaultValue={day}
      max={max}
      onChange={(e) => {
        // المتصفح يرسل قيمة فارغة أو سنة ناقصة أثناء الكتابة
        if (e.target.value >= "2000-01-01" && e.target.value <= max) router.push(`${path}?day=${e.target.value}`);
      }}
      className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-base"
    />
  );
}
