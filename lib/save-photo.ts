import "server-only";
import { logError } from "./log-error";
import { createClient } from "./supabase";

/** يحفظ صورة النموذج إذا تغيّرت. يرجع رسالة إذا ما انحفظت. */
export async function savePhoto(kind: "service" | "item", id: string, form: FormData): Promise<string | null> {
  const photo = String(form.get("photo") ?? "");
  if (!photo) return null;
  const { error } = await (await createClient()).rpc("set_photo", { p_kind: kind, p_id: id, p_image: photo === "remove" ? null : photo });
  if (!error) return null;
  logError("set_photo", error);
  return "انحفظت البيانات، لكن الصورة ما انحفظت. افتحها من القائمة وجرّب صورة ثانية";
}
