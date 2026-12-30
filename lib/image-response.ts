import "server-only";
import { UUID } from "./shop";
import { createClient } from "./supabase";

/** صورة محفوظة في قاعدة البيانات. رقمها يتغيّر مع كل صورة، فتنحفظ في المتصفح للأبد. */
export async function imageResponse(fn: "get_logo" | "get_photo" | "support_image", id: string) {
  const { data } = UUID.test(id) ? await (await createClient()).rpc(fn, { p_id: id }) : { data: null };
  const found = /^data:(image\/(?:png|jpeg));base64,(.+)$/.exec(data ?? "");
  if (!found) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(found[2], "base64"), {
    headers: { "content-type": found[1], "cache-control": fn === "support_image" ? "private, no-store" : "public, max-age=31536000, immutable" },
  });
}
