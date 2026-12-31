import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "@/lib/env";

/** تفتح بدون دخول. /whatsapp يتأكد بنفسه من توقيع الرسالة، و/remind ما يقرأ ولا يرجع شيئاً */
const PUBLIC = ["/", "/login", "/signup", "/terms", "/forgot", "/reset", "/whatsapp", "/remind"];
/** يفتحها العميل من رابطه: بطاقة الولاء والإيصال ومتابعة الطلب والمنيو وصفحة المسوّق والشعار والصور */
const PUBLIC_PATHS = /^\/(c|r|m|p|t|logo|photo)\/[^/]+$/;

/** يجدد الجلسة مع كل طلب، ويحوّل غير المسجل لصفحة الدخول. الصلاحيات الفعلية في قاعدة البيانات. */
export async function proxy(request: NextRequest) {
  const { url, key } = supabaseEnv();
  const changes: ((response: NextResponse) => void)[] = [];

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        for (const { name, value } of list) request.cookies.set(name, value);
        changes.push((response) => {
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
          for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
        });
      },
    },
  });
  const { data } = await supabase.auth.getClaims();

  const response =
    !data && !PUBLIC.includes(request.nextUrl.pathname) &&
    !PUBLIC_PATHS.test(request.nextUrl.pathname)
      ? NextResponse.redirect(new URL("/login", request.url), 303)
      : NextResponse.next({ request });
  for (const apply of changes) apply(response);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|sw\\.js$|offline\\.html$|open\\.html$|.*\\.(?:ico|png|svg|webmanifest)$).*)"],
};
