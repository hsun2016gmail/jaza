"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { searchGuide, type Article } from "@/lib/guide";

const link = "flex min-h-12 items-center rounded-xl border border-line bg-white px-4 py-2 font-medium";

export function GuideSearch({ articles }: { articles: Article[] }) {
  const [q, setQ] = useState(useSearchParams().get("q")?.slice(0, 200) ?? "");
  const asked = q.trim().length > 1;
  const found = asked ? searchGuide(articles, q) : [];
  const groups = asked ? [] : [...new Set(articles.map((a) => a.topic))].map((topic) => ({ topic, list: articles.filter((a) => a.topic === topic) }));

  function change(value: string) {
    setQ(value);
    // عشان زر الرجوع من الشرح يرجّعه لنفس البحث
    window.history.replaceState(null, "", value.trim() ? `/support/guide?q=${encodeURIComponent(value.trim())}` : "/support/guide");
  }

  return (
    <>
      <input
        type="search"
        aria-label="ابحث في الدليل"
        placeholder="مثل: كيف ألغي عملية؟"
        value={q}
        maxLength={200}
        onChange={(e) => change(e.target.value)}
        className="mt-4 block min-h-12 w-full rounded-xl border border-line bg-white px-3 text-base"
      />
      <p role="status" className="mt-3 text-muted empty:hidden">
        {asked && !found.length ? "ما لقينا شرحاً لهذا السؤال. جرّب كلمة ثانية، أو افتح تذكرة ونرد عليك." : ""}
      </p>
      {asked && (
        <ul aria-label="نتائج البحث" className="mt-3 grid gap-2">
          {found.map((a) => (
            <li key={a.id}>
              <Link href={`/support/guide/${a.id}`} className={link}>
                {a.title}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {groups.map(({ topic, list }) => (
        <section key={topic} aria-label={topic} className="mt-6">
          <h2 className="font-bold">{topic}</h2>
          <ul className="mt-2 grid gap-2">
            {list.map((a) => (
              <li key={a.id}>
                <Link href={`/support/guide/${a.id}`} prefetch={false} className={link}>
                  {a.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <Link href="/support/new" className="mt-6 grid min-h-12 place-items-center rounded-xl border border-line bg-white font-bold text-action">
        ما لقيت جوابك؟ افتح تذكرة
      </Link>
    </>
  );
}
