"use server";

import { createAdminClient } from "@/lib/admin";
import { TOKEN } from "@/lib/pager";
import { isPushEndpoint } from "@/lib/push-hosts";

/** يسجّل جوال العميل لتنبيه هذا الطلب فقط. الرمز الطويل في الرابط هو الإذن. */
export async function followOrder(token: string, endpoint: string, p256dh: string, auth: string): Promise<boolean> {
  if ([token, endpoint, p256dh, auth].some((x) => typeof x !== "string") || !TOKEN.test(token) || !isPushEndpoint(endpoint)) return false;
  const result = await createAdminClient()?.rpc("pager_subscribe", { p_token: token, p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth });
  if (result?.error) console.error("pager_subscribe failed", result.error.code, result.error.message);
  return result?.data === true;
}
