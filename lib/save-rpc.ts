import "server-only";
import { logError } from "./log-error";
import { createClient } from "./supabase";

const MESSAGES: Record<string, string> = {
  not_allowed: "ما عندك صلاحية، أو تغيّر السجل. حدّث الصفحة",
  invalid_day: "التاريخ غير مقبول",
  reason_required: "اكتب السبب، 3 حروف أو أكثر",
};

/** ينفّذ دالة كتابة في قاعدة البيانات، وهي اللي تفحص الصلاحية. يرجع رسالة للمستخدم، أو null إذا انحفظ. */
export async function saveRpc(name: string, args: Record<string, unknown>, messages: Record<string, string> = {}): Promise<string | null> {
  const { error } = await (await createClient()).rpc(name, args);
  if (!error) return null;
  const known = messages[error.message] ?? MESSAGES[error.message];
  if (!known) logError(name, error);
  return known ?? "ما انحفظ. تأكد من الإنترنت وحاول مرة ثانية";
}
