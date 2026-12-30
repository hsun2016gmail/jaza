"use server";

import { requireHq, requireUserId } from "@/lib/auth";
import { sendAlert } from "@/lib/push";
import { isPushEndpoint } from "@/lib/push-hosts";
import { createClient } from "@/lib/supabase";

export async function saveDevice(endpoint: string, p256dh: string, auth: string): Promise<boolean> {
  await requireHq();
  if (typeof endpoint !== "string" || !isPushEndpoint(endpoint)) return false;
  const { error } = await (await createClient()).rpc("save_push_device", { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth });
  if (error) console.error("save_push_device failed", error.code, error.message);
  return !error;
}

export async function removeDevice(endpoint: string) {
  await requireHq();
  const { error } = await (await createClient()).rpc("remove_push_device", { p_endpoint: endpoint });
  if (error) console.error("remove_push_device failed", error.code, error.message);
}

export async function testAlert(): Promise<boolean> {
  const [me] = await Promise.all([requireUserId(), requireHq()]);
  return (await sendAlert({ title: "إشعارات جازة شغالة", body: "بيوصلك مثل هذا عند كل مشترك أو تذكرة.", url: "/hq", tag: "test" }, { permission: "any", only: me })) > 0;
}
