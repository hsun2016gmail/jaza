"use server";

import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { KINDS, parseQty, UNITS, type Kind, type Unit } from "@/lib/stock";
import { savePhoto } from "@/lib/save-photo";
import { createClient } from "@/lib/supabase";
import type { FormState } from "../manage/_ui/form";

const MESSAGES: Record<string, string> = {
  not_allowed: "ما عندك صلاحية على هذا الصنف أو الفرع. حدّث الصفحة",
  invalid_qty: "الكمية غير صحيحة",
  invalid_branch: "اختر فرعاً ثانياً مفعّلاً",
  reason_required: "اكتب السبب، مثل: انكسر أو انتهت صلاحيته",
};
const BAD_QTY = "اكتب الكمية بشكل صحيح، مثل 12 أو 1.5";
const fail = (error: string): FormState => ({ error });
const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const scaleOf = (form: FormData, name: string) => (text(form, name) === "1000" ? 1000 : 1);

export async function saveItem(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const name = text(form, "name");
  if (!name || name.length > 100) return fail("اكتب اسم الصنف، بحد أقصى 100 حرف");
  const unit = text(form, "unit") as Unit;
  if (!id && !Object.hasOwn(UNITS, unit)) return fail("اختر الوحدة");
  const low = text(form, "low");
  const low_level = low ? parseQty(low, scaleOf(form, "scale")) : 0;
  if (low_level === null) return fail("حد التنبيه غير صحيح، اكتبه مثل 5");
  const table = (await createClient()).from("stock_items");
  const { data, error } = id
    ? await table.update({ name, low_level, active: form.has("active") }).eq("id", id).select("id")
    : await table.insert({ org_id: me.org.id, name, unit, low_level }).select("id");
  if (error?.code === "23505") return fail("فيه صنف بنفس الاسم");
  if (error || !data.length) {
    console.error("stock item failed", error?.code, error?.message);
    return fail("ما انحفظ. تأكد من الإنترنت وحاول مرة ثانية");
  }
  const photo = await savePhoto("item", data[0].id, form);
  if (photo) return fail(photo);
  redirect(`/stock/${data[0].id}`);
}

export async function moveStock(id: string, _: FormState, form: FormData): Promise<FormState> {
  const kind = text(form, "kind") as Kind;
  if (!Object.hasOwn(KINDS, kind)) return fail("اختر نوع الحركة");
  const branch = text(form, "branch");
  if (!branch) return fail("اختر الفرع");
  const to = text(form, "to");
  if (kind === "transfer" && !to) return fail("اختر الفرع اللي ينتقل له");
  const qty = parseQty(text(form, "qty"), scaleOf(form, "scale"));
  if (qty === null || (qty === 0 && kind !== "count")) return fail(BAD_QTY);
  // الصلاحية والتحقق النهائي داخل دالة قاعدة البيانات
  const { error } = await (await createClient()).rpc("move_stock", {
    p_branch_id: branch,
    p_item_id: id,
    p_kind: kind,
    p_qty: qty,
    p_note: text(form, "note").slice(0, 200),
    p_request_id: text(form, "request"),
    p_to_branch_id: kind === "transfer" ? to : null,
  });
  if (error) {
    const known = MESSAGES[error.message];
    if (!known) console.error("move_stock failed", error.code, error.message);
    return fail(known ?? "ما انحفظ. تأكد من الإنترنت وحاول مرة ثانية");
  }
  redirect(`/stock/${id}?saved=${kind}`);
}

export async function saveRecipe(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const all = (name: string) => form.getAll(name).map((v) => String(v).trim());
  const [choices, items, qtys, signs] = [all("choice"), all("item"), all("qty"), all("sign")];
  const lines: { choice: string; item_id: string; qty: number }[] = [];
  for (const [i, item_id] of items.entries()) {
    if (!item_id && !qtys[i]) continue;
    if (!item_id) return fail("اختر الصنف جنب الكمية");
    const qty = parseQty(qtys[i] ?? "");
    if (!qty || qty > 100_000) return fail("اكتب كمية كل صنف، مثل 18");
    const choice = choices[i] ?? "";
    if (lines.some((l) => l.choice === choice && l.item_id === item_id)) return fail("فيه صنف مكرر في نفس القسم. خلّه في سطر واحد");
    lines.push({ choice, item_id, qty: choice && signs[i] === "-" ? -qty : qty });
  }
  const { error } = await (await createClient()).rpc("set_recipe", { p_service_id: id, p_lines: lines });
  if (error) {
    console.error("set_recipe failed", error.code, error.message);
    return fail("ما انحفظت المكونات. حدّث الصفحة وحاول مرة ثانية");
  }
  redirect("/stock/recipes");
}
