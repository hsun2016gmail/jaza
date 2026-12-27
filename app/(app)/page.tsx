import { requireMe } from "@/lib/auth";
import { createClient } from "@/lib/supabase";

export default async function Home() {
  const me = await requireMe();
  const supabase = await createClient();
  // نفس الاستعلام للجميع: قاعدة البيانات ترجع للكاشير فرعه فقط.
  const { data: branches, error } = await supabase
    .from("branches")
    .select("id, name")
    .eq("active", true)
    .order("created_at")
    .order("name");
  if (error) throw new Error(`تعذر قراءة الفروع: ${error.message}`);

  return (
    <>
      <h1 className="text-xl font-bold">{me.role === "owner" ? "فروعك" : "فرعك"}</h1>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {branches.map((branch) => (
          <li key={branch.id} className="rounded-2xl border border-line bg-white p-4 font-medium">
            {branch.name}
          </li>
        ))}
      </ul>
      <p className="mt-6 text-muted">شاشة البيع والتقارير تُضاف في الخطوات القادمة.</p>
    </>
  );
}
