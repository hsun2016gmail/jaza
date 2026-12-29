import "server-only";
import { headers } from "next/headers";

/** عنوان الموقع اللي فتحه المستخدم، للروابط اللي تنرسل للعميل. */
export async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  return `${host.startsWith("localhost") ? "http" : "https"}://${host}`;
}
