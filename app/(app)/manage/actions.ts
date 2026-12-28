"use server";

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/admin";
import { requireOwner } from "@/lib/auth";
import { parsePrice } from "@/lib/money";
import { createClient } from "@/lib/supabase";
import type { FormState } from "./_ui/form";
import { getBranches, getCashiers } from "./data";

const fail = (error: string): FormState => ({ error });
const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

type DbResult = { data: unknown[] | null; error: { code: string; message: string } | null };

/** يرجع رسالة للمستخدم إذا ما انحفظ، أو null إذا انحفظ. */
function problem({ data, error }: DbResult, duplicate = "الاسم مستخدم من قبل"): string | null {
  if (error?.code === "23505") return duplicate;
  if (error) {
    console.error("save failed", error.code, error.message);
    return "ما انحفظ. تأكد من الإنترنت وحاول مرة ثانية";
  }
  return data?.length ? null : "هذا السجل غير موجود. ارجع للقائمة وحاول من جديد";
}

function nameOf(form: FormData): { name: string; error?: undefined } | { error: string } {
  const name = text(form, "name");
  if (!name) return { error: "اكتب الاسم" };
  if (name.length > 100) return { error: "الاسم طويل، اختصره" };
  return { name };
}

/** يقبل فرعاً مفعّلاً من منشأة المالك، أو الفرع الحالي للسجل حتى لو موقوف. */
async function branchOf(form: FormData, current?: string) {
  const id = text(form, "branch");
  return (await getBranches()).find((b) => b.id === id && (b.active || b.id === current))?.id;
}

export async function saveBranch(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const named = nameOf(form);
  if (named.error !== undefined) return fail(named.error);

  const db = await createClient();
  const error = problem(
    id
      ? await db.from("branches").update({ name: named.name, active: form.has("active") }).eq("id", id).select("id")
      : await db.from("branches").insert({ org_id: me.org.id, name: named.name }).select("id"),
  );
  if (error) return fail(error);
  redirect("/manage/branches");
}

export async function saveService(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const named = nameOf(form);
  if (named.error !== undefined) return fail(named.error);
  const price = parsePrice(text(form, "price"));
  if (price === null) return fail("اكتب السعر الأساسي بشكل صحيح، مثل 40 أو 40.50");

  const special: { org_id: string; service_id: string; branch_id: string; price: number }[] = [];
  const base: string[] = []; // فروع ترجع للسعر الأساسي
  for (const branch of await getBranches()) {
    const value = form.get(`price-${branch.id}`);
    if (value === null) continue;
    if (!String(value).trim()) {
      base.push(branch.id);
      continue;
    }
    const own = parsePrice(String(value));
    if (own === null) return fail(`سعر ${branch.name} غير صحيح`);
    special.push({ org_id: me.org.id, service_id: id ?? "", branch_id: branch.id, price: own });
  }

  const db = await createClient();
  const saved = id
    ? await db.from("services").update({ name: named.name, price, active: form.has("active") }).eq("id", id).select("id")
    : await db.from("services").insert({ org_id: me.org.id, name: named.name, price }).select("id");
  const error = problem(saved);
  if (error) return fail(error);

  const serviceId = saved.data![0].id as string;
  const results = [
    ...(await Promise.all(
      special.map((row) => savePrice(db, { ...row, service_id: serviceId })),
    )),
    base.length
      ? (await db.from("branch_service_prices").delete().eq("service_id", serviceId).in("branch_id", base)).error
      : null,
  ];
  if (results.some(Boolean)) {
    console.error("branch prices failed", results);
    return fail(
      id
        ? "انحفظت الخدمة، لكن أسعار الفروع ما انحفظت كلها. اضغط حفظ مرة ثانية"
        : "انضافت الخدمة، لكن أسعار الفروع ما انحفظت. افتحها من القائمة وأكمل الأسعار",
    );
  }
  redirect("/manage/services");
}

async function savePrice(
  db: Awaited<ReturnType<typeof createClient>>,
  row: { org_id: string; service_id: string; branch_id: string; price: number },
) {
  // تعديل ثم إضافة، لأن صلاحية المالك تسمح بتعديل السعر وحده (upsert يكتب كل الأعمدة)
  const updated = await db
    .from("branch_service_prices")
    .update({ price: row.price })
    .eq("service_id", row.service_id)
    .eq("branch_id", row.branch_id)
    .select("price");
  if (updated.error || updated.data.length) return updated.error;
  return (await db.from("branch_service_prices").insert(row)).error;
}

export async function saveBarber(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const named = nameOf(form);
  if (named.error !== undefined) return fail(named.error);

  const db = await createClient();
  const current = id
    ? (await db.from("barbers").select("branch_id").eq("id", id).maybeSingle()).data?.branch_id
    : undefined;
  const branch_id = await branchOf(form, current);
  if (!branch_id) return fail("اختر الفرع");

  const error = problem(
    id
      ? await db.from("barbers").update({ name: named.name, branch_id, active: form.has("active") }).eq("id", id).select("id")
      : await db.from("barbers").insert({ org_id: me.org.id, name: named.name, branch_id }).select("id"),
  );
  if (error) return fail(error);
  redirect("/manage/barbers");
}

const NO_SECRET = "إدارة حسابات الدخول غير مجهزة: المفتاح السري ناقص على الخادم";
const WEAK = "كلمة المرور لازم 8 أحرف أو أكثر";

export async function addCashier(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const named = nameOf(form);
  if (named.error !== undefined) return fail(named.error);
  const email = text(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("اكتب بريداً صحيحاً");
  if (password.length < 8) return fail(WEAK);
  const branch_id = await branchOf(form);
  if (!branch_id) return fail("اختر الفرع");

  const admin = createAdminClient();
  if (!admin) return fail(NO_SECRET);
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) {
    if (error.code === "email_exists") return fail("هذا البريد مستخدم لحساب ثاني");
    if (error.code === "email_address_invalid" || error.code === "validation_failed")
      return fail("اكتب بريداً صحيحاً");
    if (error.code === "weak_password") return fail("كلمة المرور ضعيفة، اختر أقوى منها");
    console.error("create cashier failed", error.code, error.status);
    return fail("ما انضاف الكاشير. حاول مرة ثانية");
  }

  const profile = await admin
    .from("profiles")
    .insert({ user_id: data.user.id, org_id: me.org.id, role: "cashier", branch_id, name: named.name });
  if (profile.error) {
    console.error("cashier profile failed", profile.error.code, profile.error.message);
    await admin.auth.admin.deleteUser(data.user.id); // ما نترك حساباً بدون فرع
    return fail("ما انضاف الكاشير. حاول مرة ثانية");
  }
  redirect("/manage/cashiers");
}

export async function saveCashier(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const named = nameOf(form);
  if (named.error !== undefined) return fail(named.error);
  // القائمة تجي بصلاحيات المالك، فتضمن أن الحساب كاشير من نفس المنشأة قبل استخدام المفتاح السري
  const cashier = (await getCashiers()).find((c) => c.id === id);
  if (!cashier) return fail("هذا الحساب غير موجود");
  const branch_id = await branchOf(form, cashier.branch.id);
  if (!branch_id) return fail("اختر الفرع");

  const password = String(form.get("password") ?? "");
  if (password) {
    if (password.length < 8) return fail(WEAK);
    const admin = createAdminClient();
    if (!admin) return fail(NO_SECRET);
    const { error } = await admin.auth.admin.updateUserById(cashier.id, { password });
    if (error) {
      console.error("cashier password failed", error.code, error.status);
      return fail(error.code === "weak_password" ? "كلمة المرور ضعيفة، اختر أقوى منها" : "ما تغيّرت كلمة المرور. حاول مرة ثانية");
    }
  }

  const db = await createClient();
  const error = problem(
    await db
      .from("profiles")
      .update({ name: named.name, branch_id, active: form.has("active") })
      .eq("user_id", cashier.id)
      .select("user_id"),
  );
  if (error) return fail(error);
  redirect("/manage/cashiers");
}
