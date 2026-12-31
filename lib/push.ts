import "server-only";
import { after } from "next/server";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { createAdminClient } from "./admin";
import type { HqPermission } from "./hq";
import { READY_TEXT, type Notified } from "./pager";

type Device = Parameters<typeof sendNotification>[0];
type Keys = { publicKey: string; privateKey: string };
/** url مسار داخل جازة يفتح مع الضغط. الإشعار الجديد بنفس tag يحل محل القديم. */
export type Alert = { title: string; body: string; url: string; tag: string; /** تنبيه قوي يبقى على الشاشة، لطلب العميل الجاهز */ strong?: boolean };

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

/** يرسل للأجهزة، ويعيد المحاولة مرة إذا كان الخلل مؤقتاً. ما يرمي خطأ. gone: أجهزة ألغت الإشعارات. */
async function pushTo(devices: Device[], alert: Alert, keys: Keys, ttl: number) {
  const options = {
    vapidDetails: { subject: process.env.URL?.startsWith("https://") ? process.env.URL : "https://jazapos.com", ...keys },
    TTL: ttl,
    urgency: "high" as const,
    timeout: 4_000,
  };
  const gone: string[] = [];
  const send = async (d: Device, again = true): Promise<boolean> => {
    try {
      await sendNotification(d, JSON.stringify(alert), options);
      return true;
    } catch (e) {
      const { statusCode, code } = e as { statusCode?: number; code?: string };
      if (statusCode === 404 || statusCode === 410) gone.push(d.endpoint);
      else if (again && (!statusCode || statusCode === 429 || statusCode >= 500)) return send(d, false);
      else console.error("push failed", statusCode ?? code, new URL(d.endpoint).host);
      return false;
    }
  };
  const results = await Promise.all(devices.map((d) => send(d)));
  return { sent: results.filter(Boolean).length, gone };
}

type To = { /** "owner" مالك النظام فقط */ permission: HqPermission | "any" | "owner"; except?: string; only?: string };

/** يرجع كم جهاز استلمته خدمة الإشعارات. ما يرمي خطأ أبداً. */
export async function sendAlert(alert: Alert, { permission, except, only }: To): Promise<number> {
  try {
    const admin = createAdminClient();
    const keys = await pushKeys();
    if (!admin || !keys) return 0;
    const { data, error } = await admin.rpc("push_targets", { p_permission: permission, p_except: except ?? null, p_only: only ?? null });
    if (error) throw error;
    const { sent, gone } = await pushTo(data as Device[], alert, keys, 86_400); // جوال مقفل يستلمه لو فتح خلال يوم
    if (gone.length) await admin.rpc("drop_push_devices", { p_endpoints: gone });
    return sent;
  } catch (e) {
    console.error("sendAlert failed", (e as { code?: string }).code ?? (e as Error).name);
    return 0;
  }
}

/** بعد ما ينتهي طلب المستخدم، فما ينتظر الإشعار ولا يتأثر لو فشل. */
export const alertLater = (alert: Alert, to: To) => after(() => sendAlert(alert, to));

/** يرسل لأجهزة موظف أو مالك بعينه. يرجع كم جهاز استلم، وما يرمي خطأ. */
export async function sendToMember(userId: string, alert: Alert): Promise<number> {
  try {
    const admin = createAdminClient();
    if (!admin) return 0;
    const { data, error } = await admin.rpc("member_devices", { p_user_id: userId });
    if (error) throw error;
    return await deliver(data as Device[], alert);
  } catch (e) {
    console.error("sendToMember failed", (e as { code?: string }).code ?? (e as Error).name);
    return 0;
  }
}
export const notifyMember = (userId: string, alert: Alert) => after(() => sendToMember(userId, alert));

async function deliver(devices: Device[], alert: Alert) {
  const keys = devices.length ? await pushKeys() : null;
  if (!keys) return 0;
  const { sent, gone } = await pushTo(devices, alert, keys, 86_400);
  if (gone.length) await createAdminClient()!.rpc("drop_push_devices", { p_endpoints: gone });
  return sent;
}

/** التذكيرات اللي حان وقتها. قاعدة البيانات تعطي كل موعد مرة وحدة. */
export async function sendDueReminders() {
  const admin = createAdminClient();
  if (!admin) return;
  const { data, error } = await admin.rpc("claim_reminders");
  if (error) return console.error("claim_reminders failed", error.code);
  await Promise.allSettled((data as { id: string; text: string; devices: Device[] }[]).map((r) => deliver(r.devices, { title: "تذكير", body: r.text, url: "/reminders", tag: `reminder-${r.id}` })));
}

/** ينبّه العميل أن طلبه جاهز. قاعدة البيانات تضمن أنه مرة وحدة، وتتأكد أن الطلب جاهز فعلاً. */
export async function notifyReady(saleId: string): Promise<Notified> {
  try {
    const admin = createAdminClient();
    if (!admin) return null;
    const { data, error } = await admin.rpc("claim_pager", { p_sale_id: saleId });
    if (error) throw error;
    if (!data) return null;
    const o = data as { token: string; name: string; order_no: number; message: string; devices: Device[] };
    if (!o.devices.length) return { devices: 0, sent: 0 };
    const keys = await pushKeys();
    const { sent } = keys
      ? await pushTo(o.devices, { title: `طلبك ${o.order_no} جاهز`, body: `${o.name}: ${o.message || READY_TEXT}`, url: `/t/${o.token}`, tag: o.token, strong: true }, keys, 1_800)
      : { sent: 0 };
    await admin.rpc("pager_result", { p_sale_id: saleId, p_sent: sent, p_failed: o.devices.length - sent });
    return { devices: o.devices.length, sent };
  } catch (e) {
    console.error("notifyReady failed", (e as { code?: string }).code ?? (e as Error).name);
    return { devices: 1, sent: 0 }; // الموظف ينادي العميل
  }
}
