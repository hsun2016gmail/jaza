import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data } = UUID.test(id) ? await (await createClient()).rpc("get_logo", { p_id: id }) : { data: null };
  const found = /^data:(image\/(?:png|jpeg));base64,(.+)$/.exec(data ?? "");
  if (!found) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(found[2], "base64"), {
    headers: { "content-type": found[1], "cache-control": "public, max-age=31536000, immutable" },
  });
}
