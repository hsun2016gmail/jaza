"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient, createLogin, deleteLogin, setPassword } from "@/lib/admin";
import { requireOwner } from "@/lib/auth";
import { isActivity } from "@/lib/activity";
import { latinDigits, parsePrice } from "@/lib/money";
import { parseChoices, type Choice } from "@/lib/options";
import { PERMISSIONS, type Permission } from "@/lib/permissions";
import { savePhoto } from "@/lib/save-photo";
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

  const camera: { camera_name?: string; camera_offset_minutes?: number } = {};
  if (form.has("camera")) {
    const clock = text(form, "clock");
    const minutes = clock === "exact" ? 0 : Number(latinDigits(text(form, "minutes")) || NaN);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 720 || (clock !== "exact" && minutes === 0)) {
      return fail("اكتب فرق ساعة الكاميرا بالدقائق، مثل 3");
    }
    camera.camera_name = text(form, "camera").slice(0, 60);
    camera.camera_offset_minutes = clock === "behind" ? -minutes : minutes;
  }

  const db = await createClient();
  const error = problem(
    id
      ? await db.from("branches").update({ name: named.name, active: form.has("active"), ...camera }).eq("id", id).select("id")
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

  const more: { description?: string; category?: string; sizes?: Choice[]; extras?: Choice[] } = {};
  if (form.has("description")) {
    more.description = text(form, "description");
    if (more.description.length > 200) return fail("الوصف طويل، اختصره إلى 200 حرف");
  }
  if (form.has("category")) {
    more.category = text(form, "category");
    if (more.category.length > 40) return fail("اسم التصنيف طويل، اختصره");
    for (const [key, label, max] of [["sizes", "الأنواع", 10], ["extras", "الإضافات", 20]] as const) {
      const list = parseChoices(form.getAll(`${key}-name`).map(String), form.getAll(`${key}-price`).map(String), max);
      if (typeof list === "string") return fail(`${label}: ${list}`);
      more[key] = list;
    }
  }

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
    ? await db.from("services").update({ name: named.name, price, active: form.has("active"), ...more }).eq("id", id).select("id")
    : await db.from("services").insert({ org_id: me.org.id, name: named.name, price, ...more }).select("id");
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
        ? "انحفظ السعر الأساسي، لكن أسعار الفروع ما انحفظت كلها. اضغط حفظ مرة ثانية"
        : "انضافت للقائمة، لكن أسعار الفروع ما انحفظت. افتحها من القائمة وأكمل الأسعار",
    );
  }
  const photo = await savePhoto("service", serviceId, form);
  if (photo) return fail(photo);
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
    ? (await db.from("barbers").select("*").eq("id", id).maybeSingle()).data
    : undefined;
  const branch_id = await branchOf(form, current?.branch_id);
  if (!branch_id) return fail("اختر الفرع");
  // نكتب العمود فقط لو تغيّر، فيشتغل الحفظ حتى قبل ملف الحسابات
  const sells = form.has("sells") === (current?.sells !== false) ? {} : { sells: form.has("sells") };

  const error = problem(
    id
      ? await db.from("barbers").update({ name: named.name, branch_id, active: form.has("active"), ...sells }).eq("id", id).select("id")
      : await db.from("barbers").insert({ org_id: me.org.id, name: named.name, branch_id, ...(form.has("sells") ? {} : { sells: false }) }).select("id"),
  );
  if (error) return fail(error);
  redirect("/manage/barbers");
}

/** الصلاحيات المختارة. {} قبل ملف الصلاحيات، و null إذا ما بقى للموظف شاشة يفتحها. */
function permissionsOf(form: FormData) {
  if (!form.has("permissions")) return {};
  const permissions = (Object.keys(PERMISSIONS) as Permission[]).filter((p) => form.has(`can_${p}`));
  return permissions.some((p) => ["sell", "report", "expenses", "stock", "prep"].includes(p)) ? { permissions } : null;
}
const NO_SCREEN = "اختر البيع أو التقرير أو المصاريف أو المخزون أو التحضير على الأقل، عشان يلقى الموظف شاشة يفتحها";

export async function addCashier(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const named = nameOf(form);
  if (named.error !== undefined) return fail(named.error);
  const branch_id = await branchOf(form);
  if (!branch_id) return fail("اختر الفرع");
  const allowed = permissionsOf(form);
  if (!allowed) return fail(NO_SCREEN);

  const login = await createLogin(text(form, "email"), String(form.get("password") ?? ""));
  if ("error" in login) return login;

  const profile = await createAdminClient()!
    .from("profiles")
    .insert({ user_id: login.id, org_id: me.org.id, role: "cashier", branch_id, name: named.name, ...allowed });
  if (profile.error) {
    console.error("cashier profile failed", profile.error.code, profile.error.message);
    await deleteLogin(login.id); // ما نترك حساباً بدون فرع
    return fail("ما انضاف المستخدم. حاول مرة ثانية");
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
  const allowed = permissionsOf(form);
  if (!allowed) return fail(NO_SCREEN);

  const password = String(form.get("password") ?? "");
  if (password) {
    const problem = await setPassword(cashier.id, password);
    if (problem) return fail(problem);
  }

  const db = await createClient();
  const error = problem(
    await db
      .from("profiles")
      .update({ name: named.name, branch_id, active: form.has("active"), ...allowed })
      .eq("user_id", cashier.id)
      .select("user_id"),
  );
  if (error) return fail(error);
  redirect("/manage/cashiers");
}

export async function saveSettings(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const named = nameOf(form);
  if (named.error !== undefined) return fail(named.error);
  const activity = text(form, "activity");
  if (!isActivity(activity)) return fail("اختر النشاط");
  const discount = latinDigits(text(form, "discount")).replace(/[%٪\s]/g, "") || "0";
  if (!/^\d{1,3}$/.test(discount) || +discount > 100) return fail("اكتب أقصى خصم بين 0 و100");
  const db = await createClient();
  const error = problem(
    await db
      .from("organizations")
      .update({ name: named.name, activity, cashier_max_discount: +discount, sell_without_worker: form.has("without") })
      .eq("id", me.org.id)
      .select("id"),
  );
  if (error) return fail(error);
  redirect("/manage/services");
}

export async function saveLoyalty(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const on = form.has("on");
  const every = Number(latinDigits(text(form, "every")) || NaN);
  const value = parsePrice(text(form, "value"), 1_000_000);
  if (on && !(Number.isInteger(every) && every >= 1 && every <= 50)) return fail("اكتب عدد العمليات بين 1 و50");
  if (text(form, "reward").length > 60) return fail("اسم المكافأة طويل. اختصره إلى 60 حرفاً");
  if (on && (value === null || value < 100)) return fail("اكتب قيمة المكافأة، من ريال إلى 10,000 ريال");
  const db = await createClient();
  const error = problem(
    await db
      .from("organizations")
      .update(on ? { loyalty_every: every, loyalty_value: value, loyalty_reward: text(form, "reward") } : { loyalty_every: 0 })
      .eq("id", me.org.id)
      .select("id"),
  );
  if (error) return fail(error);
  redirect("/manage/loyalty?saved=1");
}

export async function forgetCustomer(id: string): Promise<FormState> {
  await requireOwner();
  const { error } = await (await createClient()).rpc("forget_customer", { p_id: id });
  if (error) {
    console.error("forget_customer failed", error.code, error.message);
    return fail("ما انحذف. حاول مرة ثانية");
  }
  revalidatePath("/manage/loyalty");
  return fail("");
}

export async function saveShop(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const digits = (name: string) => latinDigits(text(form, name)).replace(/[\s()-]/g, "");
  const cr_number = digits("cr");
  if (cr_number && !/^\d{10}$/.test(cr_number)) return fail("رقم السجل التجاري 10 أرقام");
  const [contact_phone, contact_phone2] = [digits("phone"), digits("phone2")];
  for (const p of [contact_phone, contact_phone2])
    if (p && !/^\+?\d{7,15}$/.test(p)) return fail("رقم التواصل غير صحيح. اكتبه مثل 0501234567 أو 920000000");
  const [address, receipt_note] = [text(form, "address"), text(form, "note")];
  if (address.length > 200 || receipt_note.length > 200) return fail("العنوان والعبارة حدهم 200 حرف");
  const db = await createClient();
  const error = problem(
    await db
      .from("organizations")
      .update({ cr_number, contact_phone, contact_phone2, address, receipt_note })
      .eq("id", me.org.id)
      .select("id"),
  );
  if (error) return fail(error);
  const logo = text(form, "logo"); // فاضي = بدون تغيير
  if (logo) {
    const saved = await db.rpc("set_logo", { p_image: logo === "remove" ? null : logo });
    if (saved.error) {
      console.error("set_logo failed", saved.error.code, saved.error.message);
      return fail("انحفظت البيانات، لكن الشعار ما انحفظ. جرّب صورة ثانية");
    }
  }
  redirect("/manage/shop?saved=1");
}

export async function saveMenu(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const db = await createClient();
  const error = problem(await db.from("organizations").update({ menu_on: form.has("on") }).eq("id", me.org.id).select("id"));
  if (error) return fail(error);
  redirect("/manage/menu");
}
