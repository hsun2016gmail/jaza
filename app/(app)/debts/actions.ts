"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { isDay } from "@/lib/day";
import { parsePrice } from "@/lib/money";
import { saveRpc } from "@/lib/save-rpc";
import { whatsappNumber } from "@/lib/whatsapp";
import type { FormState } from "../manage/_ui/form";
import { requireDebts } from "./data";

const MESSAGES = {
  debtor_exists: "هذا الجوال مسجّل لعميل ثاني في نفس الفرع. افتح صفحته وأضف عليه",
  over_balance: "المبلغ أكثر من الباقي على العميل",
  negative_balance: "ما ينلغي الدين لأن العميل سدد منه. ألغِ السداد أولاً",
  invalid_day: "التاريخ غير مقبول. موعد السداد لازم يكون بعد تاريخ الدين",
};
const fail = (error: string): FormState => ({ error });
const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

function person(form: FormData) {
  const name = text(form, "name");
  if (name.length < 2 || name.length > 100) return { error: "اكتب اسم العميل" };
  const typed = text(form, "phone");
  const phone = typed ? whatsappNumber(typed) : "";
  if (phone === null) return { error: "رقم الجوال غير صحيح، مثل 0512345678" };
  return { p_name: name, p_phone: phone };
}
function money(form: FormData) {
  const amount = parsePrice(text(form, "amount"));
  if (amount === null) return { error: "اكتب المبلغ بشكل صحيح، مثل 150" };
  const [day, due] = [text(form, "day"), text(form, "due")];
  if (!isDay(day) || (due && !isDay(due))) return { error: "اختر التاريخ" };
  if (due && due < day) return { error: MESSAGES.invalid_day };
  return { p_amount: amount, p_note: text(form, "note").slice(0, 200), p_day: day, p_due: due || null, p_request_id: text(form, "request") };
}

export async function addDebtor(_: FormState, form: FormData): Promise<FormState> {
  await requireDebts();
  const who = person(form);
  if ("error" in who) return fail(who.error!);
  const branch = text(form, "branch");
  if (!branch) return fail("اختر الفرع");
  const entry = money(form);
  if ("error" in entry) return fail(entry.error!);
  const error = await saveRpc("add_debtor", { p_branch_id: branch, ...who, ...entry }, MESSAGES);
  if (error) return fail(error);
  redirect("/debts");
}

export async function addEntry(id: string, kind: "debt" | "payment", _: FormState, form: FormData): Promise<FormState> {
  await requireDebts();
  const entry = money(form);
  if ("error" in entry) return fail(entry.error!);
  const error = await saveRpc("add_debt_entry", { p_debtor_id: id, p_kind: kind, ...entry }, MESSAGES);
  if (error) return fail(error);
  redirect(`/debts/${id}`);
}

export async function editDebtor(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireDebts();
  const who = person(form);
  if ("error" in who) return fail(who.error!);
  const error = await saveRpc("edit_debtor", { p_id: id, ...who }, MESSAGES);
  if (error) return fail(error);
  redirect(`/debts/${id}`);
}

export async function voidEntry(id: string, debtor: string, _: FormState, form: FormData): Promise<FormState> {
  await requireDebts();
  const error = await saveRpc("void_debt_entry", { p_id: id, p_reason: text(form, "reason") }, MESSAGES);
  if (error) return fail(error);
  redirect(`/debts/${debtor}`);
}

export async function setStaff(on: boolean): Promise<string | null> {
  await requireOwner();
  const error = await saveRpc("set_debts_staff", { p_on: on });
  if (!error) revalidatePath("/", "layout"); // قائمة الكاشير تتغير
  return error;
}
