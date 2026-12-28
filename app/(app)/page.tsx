import Link from "next/link";
import { requireMe } from "@/lib/auth";
import { createClient } from "@/lib/supabase";
import { SECTIONS } from "./manage/_ui/sections";

export default async function Home() {
  const me = await requireMe();
  const supabase = await createClient();
  // نفس الاستعلام للجميع: قاعدة البيانات ترجع للكاشير فرعه فقط.
  const { data: branches, error } = await supabase
    .from("branches")
    .select("id, name")
    .eq("active", true)
    .order("name");
  if (error) throw new Error(`تعذر قراءة الفروع: ${error.message}`);

  return (
    <>
      <h1 className="text-xl font-bold">{me.role === "owner" ? "فروعك" : "فرعك"}</h1>
      <ul aria-label="الفروع" className="mt-3 grid gap-3 sm:grid-cols-2">
        {branches.map((branch) => (
          <li key={branch.id} className="rounded-2xl border border-line bg-white p-4 font-medium">
            {branch.name}
          </li>
        ))}
      </ul>
      {me.role === "owner" && (
        <>
          <h2 className="mt-8 text-xl font-bold">الإدارة</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {SECTIONS.map(({ href, name, about }) => (
              <Link key={href} href={href} className="rounded-2xl border border-line bg-white p-4">
                <span className="block font-bold text-action">{name}</span>
                <span className="text-sm text-muted">{about}</span>
              </Link>
            ))}
          </div>
        </>
      )}
      <p className="mt-6 text-muted">شاشة البيع والتقارير تُضاف في الخطوات القادمة.</p>
    </>
  );
}
