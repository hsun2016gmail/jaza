import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { guideOf } from "../data";

export const metadata: Metadata = { title: "دليل الاستخدام" };

export default async function GuideArticle({ params }: PageProps<"/support/guide/[id]">) {
  const [me, { id }] = await Promise.all([requireMe(), params]);
  const a = guideOf(me).find((x) => x.id === id);
  if (!a) notFound();
  return (
    <article className="mx-auto max-w-md">
      <Link href="/support/guide" className="inline-grid min-h-11 place-items-center font-medium text-action">
        كل الشروحات
      </Link>
      <h1 className="text-xl leading-9 font-bold">{a.title}</h1>
      <ol className="mt-4 grid gap-3">
        {a.steps.map((step, i) => (
          <li key={step} className="flex gap-3 rounded-2xl border border-line bg-white p-4 leading-7">
            {a.steps.length > 1 && <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-bold text-white">{i + 1}</span>}
            <span className="min-w-0 break-words">{step}</span>
          </li>
        ))}
      </ol>
      {a.note && <p className="mt-4 leading-7 text-muted">{a.note}</p>}
      {a.link && (
        <Link href={a.link.href} className="mt-5 grid min-h-12 place-items-center rounded-xl bg-action px-4 font-bold text-white">
          {a.link.name}
        </Link>
      )}
      <Link href="/support/new" className="mt-3 grid min-h-12 place-items-center rounded-xl border border-line bg-white px-4 font-bold text-action">
        ما ضبط معك؟ افتح تذكرة
      </Link>
    </article>
  );
}
