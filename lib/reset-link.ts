import "server-only";
import { createAdminClient } from "./admin";

/** رابط كلمة مرور جديدة: مرة وحدة، والجديد يلغي القديم. من معه الرابط يدخل الحساب، فلا يظهر إلا لصاحبه أو لمالك النظام. */
export async function resetLink(email: string, site: string): Promise<string | null> {
  const { data, error } = (await createAdminClient()?.auth.admin.generateLink({ type: "recovery", email })) ?? {};
  if (error || !data?.properties) {
    console.error("generateLink failed", error?.code);
    return null;
  }
  return `${site}/reset?token=${data.properties.hashed_token}`;
}

/** يرسل الرابط بالبريد عبر Resend. false إذا الخدمة غير مربوطة أو فشل الإرسال. */
export async function mailResetLink(email: string): Promise<boolean> {
  const { RESEND_API_KEY: key, EMAIL_FROM: from, URL: site } = process.env;
  // عنوان الموقع من إعدادات الخادم، مو من الطلب: الطلب يقدر أحد يزوّره ويحوّل الرابط لموقعه
  if (!key || !from || !site) return false;
  const link = await resetLink(email, site);
  if (!link) return false;
  try {
    const r = await fetch(`${process.env.EMAIL_API ?? "https://api.resend.com"}/emails`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "كلمة مرور جديدة لكاشير جازة",
        text: `السلام عليكم\n\nوصلنا طلب كلمة مرور جديدة لحسابك في كاشير جازة. افتح الرابط واكتبها:\n${link}\n\nالرابط يشتغل مرة وحدة ولوقت قصير. إذا ما طلبته، تجاهل الرسالة، وكلمتك الحالية ما تتغير.`,
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!r.ok) console.error("reset email failed", r.status);
    return r.ok;
  } catch (e) {
    console.error("reset email failed", (e as Error).name);
    return false;
  }
}
