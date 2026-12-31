import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { ImageType } from "./read-sheet";

const API = process.env.WHATSAPP_API ?? "https://graph.facebook.com/v24.0";
const MAX = 3_500_000; // حد حجم الصورة عند Claude بعد التحويل

export const whatsappReady = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_VERIFY_TOKEN);

const same = (a: string, b: string) => {
  const [x, y] = [a, b].map((s) => createHmac("sha256", "compare").update(s).digest());
  return timingSafeEqual(x, y);
};
export const isVerifyToken = (token: string | null) => !!token && !!process.env.WHATSAPP_VERIFY_TOKEN && same(token, process.env.WHATSAPP_VERIFY_TOKEN);

/** الرسالة من Meta فعلاً، وما تغيّر فيها حرف. */
export function isSigned(body: Buffer, signature: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET;
  return !!secret && !!signature && same(signature, `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`);
}

export type Photo = { message: string; phoneId: string; from: string | null; user: string | null; media: string; caption: string; at: Date };

const text = (v: unknown, max = 300) => (typeof v === "string" && v.length <= max ? v : null);

/** الصور فقط من بلاغ واتساب. الباقي (حالات التوصيل والنصوص) ما يهمنا. */
export function photosIn(payload: unknown): Photo[] {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const p = payload as any;
  if (p?.object !== "whatsapp_business_account" || !Array.isArray(p.entry)) return [];
  return p.entry
    .flatMap((e: any) => (Array.isArray(e?.changes) ? e.changes : []))
    .flatMap(({ value: v }: any) =>
      (Array.isArray(v?.messages) ? v.messages : []).flatMap((m: any): Photo[] => {
        const file = m?.type === "image" ? m.image : m?.type === "document" && String(m.document?.mime_type).startsWith("image/") ? m.document : null;
        const [message, media, phoneId] = [text(m?.id), text(file?.id), text(v.metadata?.phone_number_id)];
        const from = /^[1-9]\d{7,14}$/.test(m?.from) ? (m.from as string) : null;
        const user = text(m?.from_user_id) ?? text(v.contacts?.[0]?.user_id);
        const at = new Date(Number(m?.timestamp) * 1000);
        if (!message || !media || !/^\d+$/.test(media + phoneId) || !phoneId || (!from && !user) || Number.isNaN(at.getTime())) return [];
        return [{ message, phoneId, from, user, media, caption: String(file.caption ?? ""), at }];
      }),
    );
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

const headers = () => ({ authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` });

export async function downloadPhoto(id: string): Promise<{ data: string; type: ImageType }> {
  const signal = AbortSignal.timeout(12_000);
  const info = await fetch(`${API}/${id}`, { headers: headers(), signal });
  if (!info.ok) throw new Error(`واتساب رفض الصورة: ${info.status}`);
  const { url, mime_type } = (await info.json()) as { url: string; mime_type: string };
  const type = (["image/jpeg", "image/png", "image/webp"] as const).find((t) => String(mime_type).startsWith(t));
  if (!type) throw new Error("نوع الصورة غير مدعوم");
  const file = await fetch(url, { headers: headers(), signal });
  if (!file.ok) throw new Error(`ما نزلت الصورة: ${file.status}`);
  const data = Buffer.from(await file.arrayBuffer());
  if (data.length > MAX) throw new Error("الصورة كبيرة");
  return { data: data.toString("base64"), type };
}

/** رد على رسالة وصلت. لو فشل ما يأثر على التسجيل. */
export async function reply({ phoneId, from, message }: Photo, body: string) {
  if (!from) return;
  try {
    const r = await fetch(`${API}/${phoneId}/messages`, {
      method: "POST",
      headers: { ...headers(), "content-type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: from, type: "text", text: { body }, context: { message_id: message } }),
      signal: AbortSignal.timeout(6_000),
    });
    if (!r.ok) console.error("whatsapp reply failed", r.status);
  } catch (e) {
    console.error("whatsapp reply failed", (e as Error).name);
  }
}
