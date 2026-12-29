"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { isColor } from "@/lib/card-colors";
import { latinDigits, parsePrice } from "@/lib/money";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import type { FormState } from "../_ui/form";

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const FAILED = "ما انحفظ. تأكد من الإنترنت وحاول مرة ثانية";
/** عدد صحيح أكبر من صفر، أو null */
const count = (t: string, max: number) => {
  const n = latinDigits(t).replace(/,/g, "");
  return /^\d{1,7}$/.test(n) && +n >= 1 && +n <= max ? +n : null;
};

export async function saveLoyalty(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const kind = text(form, "kind");
  const ready = me.org.loyalty_points_per !== undefined; // قبل ملف النقاط ما نرسل أعمدته
  const none = { loyalty_every: 0, ...(ready && { loyalty_points_per: 0 }) };
  let change: Record<string, string | number>;
  if (kind === "stamps") {
    const every = count(text(form, "every"), 50);
    const value = parsePrice(text(form, "value"), 1_000_000);
    if (!every) return { error: "اكتب عدد العمليات بين 1 و50" };
    if (text(form, "reward").length > 60) return { error: "اسم المكافأة طويل. اختصره إلى 60 حرفاً" };
    if (value === null || value < 100) return { error: "اكتب قيمة المكافأة، من ريال إلى 10,000 ريال" };
    change = { ...none, loyalty_every: every, loyalty_value: value, loyalty_reward: text(form, "reward") };
  } else if (kind === "points" && ready) {
    const per = parsePrice(text(form, "per"), 100_000);
    if (per === null || per < 100) return { error: "اكتب كم ريال للنقطة، من 1 إلى 1000" };
    const months = +text(form, "months");
    if (![0, 3, 6, 12, 24].includes(months)) return { error: "اختر مدة النقاط" };
    change = { ...none, loyalty_points_per: per, loyalty_months: months };
  } else if (kind === "off") change = none;
  else return { error: "اختر نوع البرنامج" };
  const { data, error } = await (await createClient()).from("organizations").update(change).eq("id", me.org.id).select("id");
  if (error || !data.length) {
    console.error("saveLoyalty failed", error?.code, error?.message);
    return { error: FAILED };
  }
  redirect("/manage/loyalty?saved=1");
}

export async function saveReward(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const name = text(form, "name");
  if (!name || name.length > 60) return { error: "اكتب اسم المكافأة، بحد أقصى 60 حرفاً" };
  const points = count(text(form, "points"), 1_000_000);
  if (!points) return { error: "اكتب كم نقطة تحتاج، رقم صحيح" };
  const value = parsePrice(text(form, "value"), 1_000_000);
  if (value === null || value < 100) return { error: "اكتب قيمة المكافأة، من ريال إلى 10,000 ريال" };
  const db = (await createClient()).from("loyalty_rewards");
  const { data, error } = await (id
    ? db.update({ name, points, value, active: form.has("active") }).eq("id", id).select("id")
    : db.insert({ org_id: me.org.id, name, points, value }).select("id"));
  if (error || !data.length) {
    console.error("saveReward failed", error?.code, error?.message);
    return { error: FAILED };
  }
  redirect("/manage/loyalty/rewards");
}

export async function adjustPoints(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const points = count(text(form, "points"), 100_000);
  if (!points) return { error: "اكتب عدد النقاط، من 1 إلى 100,000" };
  const reason = text(form, "reason");
  if (reason.length < 3 || reason.length > 200) return { error: "اكتب السبب، من 3 أحرف إلى 200" };
  if (!UUID.test(text(form, "request"))) return { error: "حدّث الصفحة وحاول مرة ثانية" };
  const { error } = await (await createClient()).rpc("adjust_points", {
    p_id: id,
    p_points: text(form, "way") === "minus" ? -points : points,
    p_reason: reason,
    p_request_id: text(form, "request"),
  });
  if (error?.message === "points_short") return { error: "رصيده أقل من هذا العدد" };
  if (error?.message === "loyalty_off") return { error: "نظام النقاط متوقف. شغّله أولاً" };
  if (error) {
    console.error("adjust_points failed", error.code, error.message);
    return { error: "ما انحفظ. اضغط حفظ مرة ثانية، وما راح يتكرر" };
  }
  redirect(`/manage/loyalty/${id}?saved=1`);
}

export async function forgetCustomer(id: string): Promise<FormState> {
  await requireOwner();
  const { error } = await (await createClient()).rpc("forget_customer", { p_id: id });
  if (error) {
    console.error("forget_customer failed", error.code, error.message);
    return { error: "ما انحذف. حاول مرة ثانية" };
  }
  revalidatePath("/manage/loyalty");
  return { error: "" };
}

export async function saveCard(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const [card_color, card_accent] = [text(form, "color").toLowerCase(), text(form, "accent").toLowerCase()];
  if (!isColor(card_color) || !isColor(card_accent)) return { error: "اختر اللونين" };
  const { data, error } = await (await createClient()).from("organizations").update({ card_color, card_accent }).eq("id", me.org.id).select("id");
  if (error || !data.length) {
    console.error("saveCard failed", error?.code, error?.message);
    return { error: FAILED };
  }
  redirect("/manage/loyalty?saved=1");
}
