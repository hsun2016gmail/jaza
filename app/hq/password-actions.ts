"use server";

import { requireHq } from "@/lib/auth";
import { origin } from "@/lib/origin";
import { resetLink } from "@/lib/reset-link";
import { createClient } from "@/lib/supabase";
import { whatsappLink } from "@/lib/whatsapp";
import type { PasswordRequest } from "./password-requests";

/** رابط واتساب جاهز لصاحب الطلب. البريد والجوال من قاعدة البيانات، مو من الشاشة. */
export async function passwordLink(id: string): Promise<{ link: string } | { error: string }> {
  await requireHq("owner");
  const db = await createClient();
  const { data, error } = await db.rpc("password_requests");
  const r = (data as PasswordRequest[] | null)?.find((x) => x.id === id);
  if (error || !r?.phone) return { error: "هذا الطلب ما عاد موجوداً. حدّث الصفحة" };
  const link = await resetLink(r.email, await origin());
  if (!link) return { error: "ما تجهّز الرابط. حاول مرة ثانية" };
  await db.rpc("mark_password_sent", { p_id: id });
  return { link: whatsappLink(`السلام عليكم ${r.name}، معك كاشير جازة. هذا رابط كلمة المرور الجديدة لحساب ${r.org}:\n${link}\n\nيشتغل مرة وحدة ولوقت قصير، فلا ترسله لأحد. إذا ما طلبته تجاهله.`, r.phone) };
}
