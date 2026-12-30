"use client";

import { useDeferredValue, useState } from "react";
import { searchGuide, type Article } from "@/lib/guide";
import { TextArea } from "../../manage/_ui/fields";

/** خانة الشرح، ومعها أقرب شروحات الدليل أثناء الكتابة. تفتح في صفحة ثانية فما يضيع اللي كتبه. */
export function Message({ articles }: { articles: Article[] }) {
  const [text, setText] = useState("");
  const asked = useDeferredValue(text);
  const found = asked.trim().length >= 6 ? searchGuide(articles, asked, 3) : [];
  return (
    <div className="grid gap-3">
      <TextArea label="اشرح لنا" name="message" maxLength={1000} hint="اكتب وش كنت تسوي ووش ظهر لك." onChange={(e) => setText(e.target.value)} />
      {found.length > 0 && (
        <section aria-label="شروحات قريبة" className="rounded-xl bg-[#f7f4f1] p-3">
          <p className="text-sm font-medium">يمكن جوابك هنا:</p>
          <ul>
            {found.map((a) => (
              <li key={a.id}>
                <a href={`/support/guide/${a.id}`} target="_blank" className="flex min-h-11 items-center font-medium text-action underline">
                  {a.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
