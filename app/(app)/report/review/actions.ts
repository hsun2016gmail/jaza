"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase";
import type { FormState } from "../../manage/_ui/form";

const FAILED: FormState = { error: "ما انحفظ. تأكد من الإنترنت وحاول مرة ثانية" };

export async function markReviewed(key: string, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const note = String(form.get("note") ?? "").trim().slice(0, 300);
  const { error } = await (await createClient()).from("review_marks").insert({ org_id: me.org.id, item_key: key, note });
  if (error && error.code !== "23505") {
    console.error("review mark failed", error.code, error.message);
    return FAILED;
  }
  revalidatePath("/report/review");
  return { error: "" };
}

export async function unmark(key: string): Promise<FormState> {
  const me = await requireOwner();
  const { error } = await (await createClient()).from("review_marks").delete().eq("org_id", me.org.id).eq("item_key", key);
  if (error) {
    console.error("review unmark failed", error.code, error.message);
    return FAILED;
  }
  revalidatePath("/report/review");
  return { error: "" };
}
