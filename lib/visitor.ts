import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";

/** بصمة لعنوان الجهاز بدل العنوان نفسه، لحد عدد المحاولات فقط. */
export async function visitor() {
  const h = await headers();
  const ip = h.get("x-nf-client-connection-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update(ip).digest("hex");
}
