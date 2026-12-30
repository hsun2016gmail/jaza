import type { Metadata } from "next";
import Link from "next/link";
import { requireMe } from "@/lib/auth";
import { guideOf } from "./data";
import { GuideSearch } from "./search";

export const metadata: Metadata = { title: "دليل الاستخدام" };

export default async function GuidePage() {
  const me = await requireMe();
  return (
    <div className="mx-auto max-w-md">
      <Link href="/support" className="inline-grid min-h-11 place-items-center font-medium text-action">
        الدعم والمشاكل
      </Link>
      <h1 className="text-xl font-bold">دليل الاستخدام</h1>
      <GuideSearch articles={guideOf(me)} />
    </div>
  );
}
