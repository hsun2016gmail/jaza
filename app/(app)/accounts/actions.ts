"use server";

import { redirect } from "next/navigation";
import { isMonth, parsePercent, parseSalary, PERIODS } from "@/lib/accounts";
import { requireOwner } from "@/lib/auth";
import { parsePrice } from "@/lib/money";
import { createClient } from "@/lib/supabase";
import type { FormState } from "../manage/_ui/form";
import { isDay } from "@/lib/day";

const MESSAGES: Record<string, string> = {
  reason_required: "اكتب السبب، 3 حروف أو أكثر",
  not_allowed: "ما عندك صلاحية، أو تغيّر السجل. حدّث الصفحة",
  invalid_day: "التاريخ غير مقبول. اختر اليوم أو تاريخاً قبله",
  month_paid: "راتب هذا الشهر انصرف وانقفل حسابه. اختر شهراً ثانياً أو تراجع عن الصرف أولاً",
  month_not_finished: "الشهر ما انتهى. سجّل الصرف بعد نهايته",
  no_terms: "حدد راتبه أو نسبته أولاً",
  net_negative: "السلف والخصومات أكثر من المستحق",
  amount_changed: "تغيّر المبلغ بعد ما فتحت الصفحة. حدّثها وراجعه",
  already_saved: "انحفظ من قبل. ارجع للقائمة وتأكد",
};
const fail = (error: string): FormState => ({ error });
const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

// الصلاحية والتحقق النهائي داخل دوال قاعدة البيانات
async function call(name: string, args: Record<string, unknown>, next: string): Promise<FormState> {
  const { error } = await (await createClient()).rpc(name, args);
  if (error) {
    const known = MESSAGES[error.message];
    if (!known) console.error(`${name} failed`, error.code, error.message);
    return fail(known ?? "ما انحفظ. تأكد من الإنترنت وحاول مرة ثانية");
  }
  redirect(next);
}

export async function saveTerms(id: string, month: string, _: FormState, form: FormData): Promise<FormState> {
  const salary = parseSalary(text(form, "salary"));
  if (salary === null) return fail("اكتب الراتب بشكل صحيح، مثل 2500");
  const percent = parsePercent(text(form, "percent"));
  if (percent === null) return fail("اكتب النسبة بين 0 و100، مثل 40");
  const from = text(form, "from");
  if (!isMonth(from)) return fail("اختر الشهر");
  return call(
    "set_pay",
    { p_barber_id: id, p_salary: salary, p_percent_bp: percent, p_from_month: `${from}-01` },
    `/accounts/wages/${id}?month=${month}`,
  );
}

export async function addAdjustment(id: string, _: FormState, form: FormData): Promise<FormState> {
  const kind = text(form, "kind");
  const amount = parsePrice(text(form, "amount"));
  if (amount === null) return fail("اكتب المبلغ بشكل صحيح، مثل 200");
  const day = text(form, "day");
  if (!isDay(day)) return fail("اختر التاريخ");
  const note = text(form, "note");
  if (kind === "deduction" && note.length < 2) return fail("اكتب سبب الخصم");
  return call(
    "add_adjustment",
    { p_barber_id: id, p_kind: kind, p_amount: amount, p_note: note, p_day: day, p_request_id: text(form, "request") },
    `/accounts/wages/${id}?month=${day.slice(0, 7)}`,
  );
}

export async function payWorker(id: string, month: string, net: number): Promise<FormState> {
  return call("pay_worker", { p_barber_id: id, p_month: `${month}-01`, p_expected_net: net }, `/accounts/wages/${id}?month=${month}`);
}

/** يرجع لصفحة داخل التطبيق فقط */
const inside = (path: string) => (/^\/(accounts|expenses)(?=[/?]|$)/.test(path) ? path : "/accounts");

export async function voidAdjustment(id: string, back: string, _: FormState, form: FormData): Promise<FormState> {
  return call("void_adjustment", { p_id: id, p_reason: text(form, "reason") }, inside(back));
}
export async function voidPayroll(id: string, back: string, _: FormState, form: FormData): Promise<FormState> {
  return call("void_payroll", { p_id: id, p_reason: text(form, "reason") }, inside(back));
}
export async function voidExpense(id: string, back: string, _: FormState, form: FormData): Promise<FormState> {
  return call("void_expense", { p_id: id, p_reason: text(form, "reason") }, inside(back));
}

export async function addExpense(_: FormState, form: FormData): Promise<FormState> {
  const amount = parsePrice(text(form, "amount"));
  if (amount === null) return fail("اكتب المبلغ بشكل صحيح، مثل 35.50");
  const branch = text(form, "branch");
  if (!branch) return fail("اختر الفرع");
  const category = text(form, "category");
  if (!category) return fail("اختر نوع المصروف");
  const note = text(form, "note");
  if (category === "other" && note.length < 2) return fail("اكتب وش هو المصروف في الملاحظة");
  const day = text(form, "day");
  if (!isDay(day)) return fail("اختر التاريخ");
  return call(
    "add_expense",
    { p_branch_id: branch, p_category: category, p_amount: amount, p_note: note, p_day: day, p_request_id: text(form, "request") },
    `/expenses?month=${day.slice(0, 7)}`,
  );
}

export async function addFixed(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const name = text(form, "name");
  if (!name || name.length > 100) return fail("اكتب الاسم");
  const branch_id = text(form, "branch");
  if (!branch_id) return fail("اختر الفرع");
  const amount = parsePrice(text(form, "amount"), 1_000_000_000);
  if (amount === null) return fail("اكتب المبلغ بشكل صحيح، مثل 60000");
  const months = Number(text(form, "months"));
  const start = text(form, "start");
  if (!(months in PERIODS) || !isMonth(start)) return fail("اختر المدة وبدايتها");
  const { error } = await (await createClient())
    .from("fixed_costs")
    .insert({ org_id: me.org.id, branch_id, name, amount, months, start_month: `${start}-01` });
  if (error) {
    console.error("fixed cost failed", error.code, error.message);
    return fail("ما انحفظ. تأكد من الإنترنت وحاول مرة ثانية");
  }
  redirect("/accounts/fixed");
}

export async function endFixed(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const end = text(form, "end");
  if (end && !isMonth(end)) return fail("اختر الشهر");
  const { data, error } = await (await createClient())
    .from("fixed_costs")
    .update({ end_month: end ? `${end}-01` : null })
    .eq("id", id)
    .select("id");
  if (error || !data.length) {
    console.error("end fixed failed", error?.code, error?.message);
    return fail("ما انحفظ. تأكد من الإنترنت وحاول مرة ثانية");
  }
  redirect("/accounts/fixed");
}
