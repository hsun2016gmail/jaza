"use server";

import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { TICKET_KINDS } from "@/lib/hq";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import type { FormState } from "../manage/_ui/form";

export async function openTicket(_: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const [kind, message, request] = ["kind", "message", "request"].map((k) => String(form.get(k) ?? "").trim());
  if (!Object.hasOwn(TICKET_KINDS, kind) || !UUID.test(request)) return { error: "حدّث الصفحة وحاول مرة ثانية" };
  if (message.length < 5) return { error: "اشرح المشكلة بكلمات أكثر" };
  if (message.length > 1000) return { error: "الرسالة طويلة، اختصرها إلى 1000 حرف" };
  const { error } = await (await createClient()).rpc("open_ticket", { p_kind: kind, p_message: message, p_request_id: request });
  if (error?.message === "too_many_tickets") return { error: "عندك 10 رسائل مفتوحة. انتظر الرد، أو راسلنا بالواتساب" };
  if (error) {
    console.error("open_ticket failed", error.code, error.message);
    return { error: "ما انرسلت. تأكد من الإنترنت وحاول مرة ثانية" };
  }
  redirect("/support");
}
