import { createServerClient, parseCookieHeader } from "@supabase/ssr";
import type { Instrumentation } from "next";

/** أي شاشة تعطلت على الخادم تنكتب في سجل منشأة الداخل، ويشوفه الدعم جنب تذكرته. */
export const onRequestError: Instrumentation.onRequestError = async (error, request) => {
  const one = (name: string) => [request.headers[name]].flat()[0] ?? "";
  if (!one("cookie").includes("auth-token")) return; // بدون دخول ما نعرف المنشأة
  const [{ writeError }, { supabaseEnv }] = await Promise.all([import("./lib/log-error"), import("./lib/env")]);
  try {
    const { url, key } = supabaseEnv();
    const db = createServerClient(url, key, {
      cookies: { getAll: () => parseCookieHeader(one("cookie")).map(({ name, value = "" }) => ({ name, value })), setAll() {} },
    });
    const { message, digest } = error as { message?: string; digest?: string };
    await writeError(db, request.path, `${message ?? "خطأ"}${digest ? ` [${digest}]` : ""}`, "server", one("user-agent"));
  } catch {}
};
