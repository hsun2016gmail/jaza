import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { supabaseEnv } from "@/lib/env";
import { TOKEN, type PagerView } from "@/lib/pager";
import { pushPublicKey } from "@/lib/push";
import { createClient } from "@/lib/supabase";
import { Tracker } from "./tracker";

export const metadata: Metadata = { title: "متابعة طلبك", robots: { index: false }, referrer: "no-referrer" };

/** بيجر العميل من رابطه، بدون دخول. */
export default async function TrackPage({ params }: PageProps<"/t/[token]">) {
  const { token } = await params;
  if (!TOKEN.test(token)) notFound();
  const [{ data, error }, pushKey] = await Promise.all([(await createClient()).rpc("public_pager", { p_token: token }), pushPublicKey()]);
  if (error) throw new Error(`تعذر قراءة الطلب: ${error.message}`);
  if (!data)
    return (
      <main className="mx-auto grid min-h-dvh max-w-sm place-content-center px-4 text-center">
        <h1 className="text-xl font-bold">انتهى رابط هذا الطلب</h1>
        <p className="mt-2 text-muted">الرابط يشتغل 12 ساعة من وقت الطلب.</p>
      </main>
    );
  // الصفحة تسأل قاعدة البيانات مباشرة كل ثوانٍ بالمفتاح العام، وما يرجع لها إلا هذا الطلب
  return <Tracker token={token} first={data as PagerView} api={supabaseEnv()} pushKey={pushKey} />;
}
