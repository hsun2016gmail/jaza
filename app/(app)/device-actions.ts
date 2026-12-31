"use server";

import { requireMe } from "@/lib/auth";
import { sendToMember } from "@/lib/push";
import { isPushEndpoint } from "@/lib/push-hosts";
import { createClient } from "@/lib/supabase";

export async function saveDevice(endpoint: string, p256dh: string, auth: string): Promise<boolean> {
  await requireMe();
  if (typeof endpoint !== "string" || !isPushEndpoint(endpoint)) return false;
  const { error } = await (await createClient()).rpc("save_push_device", { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth });
  if (error) console.error("save_push_device failed", error.code, error.message);
  return !error;
}
export async function removeDevice(endpoint: string) {
  await requireMe();
  const { error } = await (await createClient()).rpc("remove_push_device", { p_endpoint: endpoint });
  if (error) console.error("remove_push_device failed", error.code, error.message);
}
export async function testAlert(): Promise<boolean> {
  const me = await requireMe();
  return (await sendToMember(me.userId, { title: "إشعارات جازة شغالة", body: "بيوصلك مثل هذا في وقته.", url: "/home", tag: "test" })) > 0;
}
