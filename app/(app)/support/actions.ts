"use server";

import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { TICKET_KINDS } from "@/lib/hq";
import { alertLater } from "@/lib/push";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import type { FormState } from "../manage/_ui/form";

const read = (form: FormData, ...names: string[]) => names.map((k) => String(form.get(k) ?? "").trim());

const FAILED = "ما انرسلت. اضغط إرسال مرة ثانية، وما راح تتكرر";
const ERRORS: Record<string, string> = {
  too_many_tickets: "عندك 10 تذاكر مفتوحة. انتظر الرد، أو راسلنا بالواتساب",
  too_many_messages: "وصلت الحد اليومي للرسائل. كمّل معنا بالواتساب",
};

export async function openTicket(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireMe();
  const [kind, message, request, image] = read(form, "kind", "message", "request", "image");
  if (!Object.hasOwn(TICKET_KINDS, kind) || !UUID.test(request)) return { error: "حدّث الصفحة وحاول مرة ثانية" };
  if (message.length < 5) return { error: "اشرح المشكلة بكلمات أكثر" };
  if (message.length > 1000) return { error: "الرسالة طويلة، اختصرها إلى 1000 حرف" };
  const { data, error } = await (await createClient()).rpc("open_support", {
    p_kind: kind,
    p_message: message,
    p_stopped: form.has("stopped"),
    p_image: image || null,
    p_request_id: request,
  });
  if (error) {
    console.error("open_support failed", error.code, error.message);
    return { error: ERRORS[error.message] ?? FAILED };
  }
  const stopped = kind === "problem" && form.has("stopped");
  alertLater(
    { title: `${stopped ? "تذكرة حرجة" : "تذكرة جديدة"} من ${me.org.name}`, body: message.slice(0, 150), url: `/hq/issues/${data}`, tag: data },
    { permission: "support" },
  );
  redirect(`/support/${data}`);
}

export async function replyTicket(id: string, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireMe();
  const [message, request, image] = read(form, "message", "request", "image");
  if (!UUID.test(request)) return { error: "حدّث الصفحة وحاول مرة ثانية" };
  if (!message && !image) return { error: "اكتب رسالتك أو أرفق صورة" };
  if (message.length > 1000) return { error: "الرسالة طويلة، اختصرها إلى 1000 حرف" };
  const { error } = await (await createClient()).rpc("reply_support", { p_id: id, p_body: message, p_image: image || null, p_request_id: request });
  if (error) {
    console.error("reply_support failed", error.code, error.message);
    return { error: ERRORS[error.message] ?? FAILED };
  }
  alertLater({ title: `رد من ${me.org.name}`, body: message.slice(0, 150) || "أرسل صورة", url: `/hq/issues/${id}`, tag: id }, { permission: "support" });
  redirect(`/support/${id}`);
}

export async function rateTicket(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireMe();
  const [rating, note] = read(form, "rating", "note");
  if (!/^[1-5]$/.test(rating)) return { error: "اختر تقييمك" };
  if (note.length > 300) return { error: "الملاحظة طويلة، اختصرها إلى 300 حرف" };
  const { error } = await (await createClient()).rpc("rate_support", { p_id: id, p_rating: +rating, p_note: note });
  if (error) {
    console.error("rate_support failed", error.code, error.message);
    return { error: "ما انحفظ التقييم. حاول مرة ثانية" };
  }
  redirect(`/support/${id}`);
}
