"use server";

import { redirect } from "next/navigation";
import { createLogin, deleteLogin, setPassword, WEAK } from "@/lib/admin";
import { requireHq, requireUserId } from "@/lib/auth";
import { alertLater } from "@/lib/push";
import { isDay } from "@/lib/day";
import { formatPrice, latinDigits, parsePrice } from "@/lib/money";
import { isPlan } from "@/lib/plans";
import { addPeriod, HQ_PERMISSIONS, parseCode, PRIORITIES, startOf, type HqPermission } from "@/lib/hq";
import { UUID } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import { whatsappNumber } from "@/lib/whatsapp";
import { getHq } from "@/app/hq/data";
import type { FormState } from "@/app/(app)/manage/_ui/form";

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

export async function addSubscriber(_: FormState, form: FormData): Promise<FormState> {
  await requireHq("subscribers");
  const [name, owner] = [text(form, "name"), text(form, "owner")];
  if (!name) return { error: "اكتب اسم المنشأة" };
  if (!owner) return { error: "اكتب اسم المالك" };
  if (name.length > 100 || owner.length > 100) return { error: "فيه اسم طويل، اختصره" };
  const days = latinDigits(text(form, "days"));
  if (!/^\d{1,3}$/.test(days) || +days < 1 || +days > 365) return { error: "مدة التجربة من 1 إلى 365 يوماً" };

  const login = await createLogin(text(form, "email"), String(form.get("password") ?? ""));
  if ("error" in login) return login;

  const { error } = await (await createClient()).rpc("add_subscriber", {
    p_user_id: login.id,
    p_org: name,
    p_owner: owner,
    p_trial_days: +days,
  });
  if (error) {
    console.error("add_subscriber failed", error.code, error.message);
    await deleteLogin(login.id); // ما نترك حساباً بدون منشأة
    return { error: "ما انضاف المشترك. حاول مرة ثانية" };
  }
  redirect("/hq/subscribers");
}

export async function saveSubscriber(id: string, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireHq();
  const day = text(form, "last_day");
  if (day && !isDay(day)) return { error: "التاريخ غير صحيح" };
  const phone = text(form, "phone") ? whatsappNumber(text(form, "phone")) : "";
  if (phone === null) return { error: "رقم الجوال غير صحيح. اكتبه مثل 0501234567" };
  if (text(form, "note").length > 1000) return { error: "الملاحظات طويلة، اختصرها إلى 1000 حرف" };
  const db = await createClient();

  const password = String(form.get("password") ?? "");
  if (password) {
    if (!me.owner) return { error: "كلمة المرور يغيّرها مالك النظام فقط" };
    // القائمة ما فيها إلا ملاك المنشآت المشتركة، فما يتغيّر بها حساب غيرهم
    const { ready, subscribers } = await getHq();
    const owner = subscribers.find((s) => s.id === id)?.owner_id;
    if (!owner) return { error: "هذا المشترك غير موجود" };
    const problem = await changePassword(owner, password, ready);
    if (problem) return { error: problem };
  }
  // كل قسم من النموذج يظهر لصاحب صلاحيته فقط، وقاعدة البيانات تتأكد منها
  if (form.has("billing")) {
    const { error } = await db.rpc("set_subscriber", { p_org_id: id, p_trial_last_day: day || null, p_suspended: !form.has("active") });
    if (error) {
      console.error("set_subscriber failed", error.code, error.message);
      return { error: "ما انحفظ. تأكد من الإنترنت وحاول مرة ثانية" };
    }
  }
  if (form.has("plan")) {
    const { error } = await db.rpc("set_plan", { p_org_id: id, p_plan: text(form, "plan") });
    if (error) {
      console.error("set_plan failed", error.code, error.message);
      return { error: "ما تغيّرت الباقة. حاول مرة ثانية" };
    }
  }
  if (form.has("marketer")) {
    const { error } = await db.rpc("set_referral", { p_org_id: id, p_marketer_id: text(form, "marketer") || null });
    if (error) {
      console.error("set_referral failed", error.code, error.message);
      return { error: "ما انحفظ المسوّق. حاول مرة ثانية" };
    }
  }
  if (form.has("note")) {
    const { error } = await db.rpc("save_subscriber_info", { p_org_id: id, p_phone: phone || null, p_note: text(form, "note") });
    if (error) {
      console.error("save_subscriber_info failed", error.code, error.message);
      return { error: "ما انحفظ الجوال والملاحظات. حاول مرة ثانية" };
    }
  }
  redirect("/hq/subscribers");
}

/** للمالك فقط. تتسجل في السجل قبل ما تتغيّر. */
async function changePassword(user: string, password: string, log: boolean) {
  if (password.length < 8) return WEAK;
  if (log) {
    const { error } = await (await createClient()).rpc("log_password_change", { p_user_id: user });
    if (error) return "ما تغيّرت كلمة المرور. حاول مرة ثانية";
  }
  return setPassword(user, password);
}

export async function addPayment(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireHq("billing");
  const amount = parsePrice(text(form, "amount"));
  if (!amount) return { error: "اكتب المبلغ بشكل صحيح، مثل 99" };
  const months = Number(text(form, "months"));
  if (![1, 3, 6, 12].includes(months)) return { error: "اختر مدة الاشتراك" };
  const plan = text(form, "plan"); // ناقصة قبل ملف الباقات
  if (plan && !isPlan(plan)) return { error: "اختر الباقة" };
  const day = text(form, "paid_on");
  const s = (await getHq()).subscribers.find((x) => x.id === id);
  if (!s) return { error: "هذا المشترك غير موجود" };
  if (!isDay(day) || day > s.today) return { error: "تاريخ الدفع غير صحيح" };
  const note = text(form, "note");
  if (note.length > 200) return { error: "الملاحظة طويلة، اختصرها إلى 200 حرف" };
  const request = text(form, "request");
  if (!UUID.test(request)) return { error: "حدّث الصفحة وحاول مرة ثانية" };
  const { error } = await (await createClient()).rpc(plan ? "pay_plan" : "record_payment", {
    p_org_id: id,
    p_amount: amount,
    p_paid_on: day,
    p_months: months,
    p_until: addPeriod(startOf(s), months),
    p_note: note,
    p_request_id: request,
    ...(plan && { p_plan: plan }),
  });
  if (error) {
    console.error("record_payment failed", error.code, error.message);
    return { error: "ما انحفظت الدفعة. اضغط حفظ مرة ثانية، وما راح تتكرر" };
  }
  alertLater(
    { title: `دفعة اشتراك من ${s.name}`, body: `${formatPrice(amount)}، المدة ${months === 1 ? "شهر" : months === 12 ? "سنة" : `${months} شهور`}`, url: `/hq/subscribers/${id}`, tag: request },
    { permission: "billing", except: await requireUserId() }, // اللي سجّلها يدري عنها
  );
  redirect(`/hq/subscribers/${id}`);
}

export async function voidPayment(org: string, id: string) {
  await requireHq("billing");
  const { error } = await (await createClient()).rpc("void_payment", { p_id: id });
  if (error) throw new Error(`تعذر إلغاء الدفعة: ${error.message}`);
  redirect(`/hq/subscribers/${org}`);
}

export async function saveTicket(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireHq("support");
  const [reply, priority, assignee, request, image] = ["reply", "priority", "assignee", "request", "image"].map((k) => text(form, k));
  if (reply.length > 1000) return { error: "الرد طويل، اختصره إلى 1000 حرف" };
  if (!Object.hasOwn(PRIORITIES, priority) || !UUID.test(request)) return { error: "حدّث الصفحة وحاول مرة ثانية" };
  const { error } = await (await createClient()).rpc("hq_save_ticket", {
    p_id: id,
    p_body: reply,
    p_image: image || null,
    p_priority: priority,
    p_assignee: assignee || null,
    p_closed: form.has("closed"),
    p_request_id: request,
  });
  if (error?.message === "invalid_assignee") return { error: "هذا الموظف ما عنده صلاحية الدعم. حدّث الصفحة واختر غيره" };
  if (error) {
    console.error("hq_save_ticket failed", error.code, error.message);
    return { error: "ما انحفظ. اضغط حفظ مرة ثانية، وما راح يتكرر الرد" };
  }
  redirect(`/hq/issues/${id}`);
}

export async function saveMember(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  await requireHq("owner");
  const name = text(form, "name");
  if (!name || name.length > 100) return { error: "اكتب اسم الموظف" };
  const permissions = (Object.keys(HQ_PERMISSIONS) as HqPermission[]).filter((p) => form.has(`can_${p}`));
  if (!permissions.length) return { error: "اختر صلاحية وحدة على الأقل" };

  let user = id;
  const password = String(form.get("password") ?? "");
  if (!user) {
    const login = await createLogin(text(form, "email"), password);
    if ("error" in login) return login;
    user = login.id;
  } else if (password) {
    if (!(await getHq()).members.some((m) => m.id === user)) return { error: "هذا الموظف غير موجود" };
    const problem = await changePassword(user, password, true);
    if (problem) return { error: problem };
  }
  const { error } = await (await createClient()).rpc("save_hq_member", {
    p_user_id: user,
    p_name: name,
    p_permissions: permissions,
    p_active: !id || form.has("active"),
  });
  if (error) {
    console.error("save_hq_member failed", error.code, error.message);
    if (!id) await deleteLogin(user); // ما نترك حساباً بدون صلاحيات
    return { error: "ما انحفظ الموظف. حاول مرة ثانية" };
  }
  redirect("/hq/team");
}

export async function saveMarketer(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  await requireHq("marketing");
  const name = text(form, "name");
  if (!name || name.length > 100) return { error: "اكتب اسم المسوّق" };
  const phone = text(form, "phone") ? whatsappNumber(text(form, "phone")) : "";
  if (phone === null) return { error: "رقم الجوال غير صحيح. اكتبه مثل 0501234567" };
  const code = parseCode(text(form, "code"));
  if (!code) return { error: "الكود من 3 إلى 20 حرفاً إنجليزياً أو رقماً، بدون مسافات" };
  const percent = latinDigits(text(form, "percent")).replace(/[%٪\s]/g, "");
  if (!/^\d{1,3}$/.test(percent) || +percent < 1 || +percent > 100) return { error: "اكتب النسبة بين 1 و100" };
  const { data, error } = await (await createClient()).rpc("save_marketer", {
    p_id: id,
    p_name: name,
    p_phone: phone || null,
    p_code: code,
    p_percent: +percent,
    p_every_payment: text(form, "every") === "1",
    p_active: !id || form.has("active"),
  });
  if (error?.code === "23505") return { error: "هذا الكود مستخدم لمسوّق ثاني" };
  if (error) {
    console.error("save_marketer failed", error.code, error.message);
    return { error: "ما انحفظ المسوّق. حاول مرة ثانية" };
  }
  redirect(id ? "/hq/marketers" : `/hq/marketers/${data}`);
}

export async function addPayout(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireHq("billing");
  const amount = parsePrice(text(form, "amount"));
  if (!amount) return { error: "اكتب المبلغ بشكل صحيح" };
  const day = text(form, "paid_on");
  if (!isDay(day)) return { error: "تاريخ الدفع غير صحيح" };
  if (text(form, "note").length > 200) return { error: "الملاحظة طويلة، اختصرها إلى 200 حرف" };
  if (!UUID.test(text(form, "request"))) return { error: "حدّث الصفحة وحاول مرة ثانية" };
  const { error } = await (await createClient()).rpc("pay_marketer", {
    p_id: id,
    p_amount: amount,
    p_paid_on: day,
    p_note: text(form, "note"),
    p_request_id: text(form, "request"),
  });
  if (error?.message === "more_than_due") return { error: "المبلغ أكثر من المستحق له" };
  if (error) {
    console.error("pay_marketer failed", error.code, error.message);
    return { error: "ما انحفظ. اضغط حفظ مرة ثانية، وما راح يتكرر" };
  }
  redirect(`/hq/marketers/${id}`);
}

export async function voidPayout(marketer: string, id: string) {
  await requireHq("billing");
  const { error } = await (await createClient()).rpc("void_payout", { p_id: id });
  if (error) throw new Error(`تعذر إلغاء دفع العمولة: ${error.message}`);
  redirect(`/hq/marketers/${marketer}`);
}
