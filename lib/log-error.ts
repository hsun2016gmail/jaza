import "server-only";
import { headers } from "next/headers";
import { after } from "next/server";
import { cleanMessage, cleanPlace, deviceOf } from "./errors";
import { createClient } from "./supabase";

type Client = Awaited<ReturnType<typeof createClient>>;

/** يكتب في سجل المنشأة باسم الداخل. ما يرمي خطأ أبداً، والخطأ الأصلي مطبوع في سجل الخادم. */
export async function writeError(db: Client, url: string, message: string, code: string, agent: string) {
  try {
    await db
      .rpc("log_error", { p_place: cleanPlace(url), p_message: cleanMessage(message), p_code: code, p_device: deviceOf(agent) })
      .abortSignal(AbortSignal.timeout(3_000));
  } catch {}
}

/** لأمر فشل لسبب غير متوقع: يطبعه، ويحفظه في سجل المنشأة بعد ما يوصل الرد للمستخدم. */
export function logError(what: string, error: { code?: string; message?: string } | null | undefined) {
  console.error(`${what} failed`, error?.code, error?.message);
  after(async () => {
    const h = await headers();
    await writeError(await createClient(), h.get("referer") ?? "", `${what}: ${error?.message ?? "ما تغيّر شيء"}`, error?.code ?? "", h.get("user-agent") ?? "");
  });
}
