import "server-only";
import { after } from "next/server";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { createAdminClient } from "./admin";
import type { HqPermission } from "./hq";

type Device = Parameters<typeof sendNotification>[0];
type Keys = { publicKey: string; privateKey: string };
/** url مسار داخل جازة يفتح مع الضغط. الإشعار الجديد بنفس tag يحل محل القديم. */
export type Alert = { title: string; body: string; url: string; tag: string };

/** مفاتيح الإرسال من قاعدة البيانات، وتنشأ أول مرة. null قبل تشغيل ملف الإشعارات أو بدون المفتاح السري. */
async function pushKeys(): Promise<Keys | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.rpc("push_keys");
  if (error) {
    if (error.code !== "PGRST202") console.error("push_keys failed", error.code, error.message);
    return null;
  }
  if (data) return data as Keys;
  const made = generateVAPIDKeys();
  return (await admin.rpc("push_keys", { p_public: made.publicKey, p_private: made.privateKey })).data as Keys | null;
}
export const pushPublicKey = async () => (await pushKeys())?.publicKey ?? null;

type To = { permission: HqPermission | "any"; except?: string; only?: string };

/** يرجع كم جهاز استلمته خدمة الإشعارات. ما يرمي خطأ أبداً. */
export async function sendAlert(alert: Alert, { permission, except, only }: To): Promise<number> {
  try {
    const admin = createAdminClient();
    const keys = await pushKeys();
    if (!admin || !keys) return 0;
    const { data, error } = await admin.rpc("push_targets", { p_permission: permission, p_except: except ?? null, p_only: only ?? null });
    if (error) throw error;
    const devices = data as Device[];
    const options = {
      vapidDetails: { subject: process.env.URL?.startsWith("https://") ? process.env.URL : "https://jazapos.com", ...keys },
      TTL: 86_400, // جوال مقفل يستلمه لو فتح خلال يوم
      urgency: "high" as const,
      timeout: 5_000,
    };
    const results = await Promise.allSettled(devices.map((d) => sendNotification(d, JSON.stringify(alert), options)));
    const gone: string[] = [];
    results.forEach((r, i) => {
      if (r.status === "fulfilled") return;
      const { statusCode } = r.reason as { statusCode?: number };
      if (statusCode === 404 || statusCode === 410) gone.push(devices[i].endpoint);
      else console.error("push failed", statusCode ?? (r.reason as { code?: string }).code, new URL(devices[i].endpoint).host);
    });
    if (gone.length) await admin.rpc("drop_push_devices", { p_endpoints: gone });
    return results.filter((r) => r.status === "fulfilled").length;
  } catch (e) {
    console.error("sendAlert failed", (e as { code?: string }).code ?? (e as Error).name);
    return 0;
  }
}

/** بعد ما ينتهي طلب المستخدم، فما ينتظر الإشعار ولا يتأثر لو فشل. */
export const alertLater = (alert: Alert, to: To) => after(() => sendAlert(alert, to));
