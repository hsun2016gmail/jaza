import { isSignedIn } from "@/lib/auth";
import { notifyReady } from "@/lib/push";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";

/** «جاهز» مع البيجر: يحفظ الحالة بصلاحية الموظف نفسه، وبعدها فقط ينبّه العميل. */
export async function POST(request: Request) {
  if (!(await isSignedIn())) return Response.json(null, { status: 401 });
  const id = await request.text();
  if (!UUID.test(id)) return Response.json(null, { status: 400 });
  const { error } = await (await createClient()).rpc("set_prep", { p_sale_id: id, p_ready: true });
  if (error) return Response.json(null, { status: error.message === "not_allowed" ? 403 : 500 });
  return Response.json(await notifyReady(id));
}
