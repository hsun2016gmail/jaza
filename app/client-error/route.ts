import { isSignedIn } from "@/lib/auth";
import { writeError } from "@/lib/log-error";
import { createClient } from "@/lib/supabase";

/** خطأ صار في متصفح الداخل. الحد والمنشأة في قاعدة البيانات. */
export async function POST(request: Request) {
  if (!(await isSignedIn())) return new Response(null, { status: 401 });
  const text = await request.text();
  if (text.length <= 2_000) await writeError(await createClient(), request.headers.get("referer") ?? "", text, "client", request.headers.get("user-agent") ?? "");
  return new Response(null, { status: 204 });
}
