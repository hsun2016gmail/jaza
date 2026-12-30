import type { Plan } from "./plans";

export type Subscriber = {
  id: string;
  name: string;
  owner_id: string | null;
  owner_name: string | null;
  owner_email: string | null;
  phone: string | null;
  branches: number;
  created_at: string;
  trial_last_day: string | null;
  suspended: boolean;
  today: string;
  /** الباقي يجي مع ملف JAZA HQ */
  signed_up?: boolean;
  note?: string;
  activity?: string;
  subscribed?: boolean;
  staff?: number;
  items?: number;
  last_sale?: string | null;
  sales_7?: number;
  sales_30?: number;
  /** ناقصة لين يتشغّل ملف الباقات */
  plan?: Plan;
};
/** صلاحيات موظف الإدارة. قاعدة البيانات هي اللي تفرضها. */
export const HQ_PERMISSIONS = {
  subscribers: "المشتركون: إضافة وجوال وملاحظات",
  billing: "الاشتراكات: دفعات وتمديد وإيقاف",
  support: "مشاكل المشتركين والرد عليها",
  marketing: "التسويق بالعمولة: المسوّقون وأكوادهم",
} as const;
export type HqPermission = keyof typeof HQ_PERMISSIONS;
export type HqMe = { owner: boolean; name: string; permissions: HqPermission[] };
export type Member = { id: string; name: string; email: string; permissions: HqPermission[]; active: boolean };
export type LogLine = { id: number; at: string; user_name: string; subject: string; action: string };

export type SubPayment = { id: string; org_id: string; amount: number; months: number; paid_on: string; until: string; note: string; voided: boolean };
export type Ticket = {
  id: string;
  org_id: string;
  org_name: string;
  user_name: string;
  kind: TicketKind;
  message: string;
  closed: boolean;
  created_at: string;
  /** الباقي يجي مع ملف التذاكر */
  no?: number;
  priority?: Priority;
  /** آخر رسالة من الدعم، فالدور على المشترك */
  answered?: boolean;
  assignee?: string | null;
  assignee_name?: string | null;
  rating?: number | null;
  rating_note?: string;
  updated_at?: string;
};
export type TicketMessage = { id: string; from_support: boolean; user_name: string; body: string; has_image: boolean; created_at: string };
export const PRIORITIES = { critical: "حرجة", high: "عالية", normal: "متوسطة", low: "منخفضة" } as const;
export type Priority = keyof typeof PRIORITIES;
export const RATINGS = [
  ["5", "ممتاز"],
  ["4", "جيد"],
  ["3", "مقبول"],
  ["2", "ضعيف"],
  ["1", "سيئ"],
] as const;

/** اللي ينتظر ردنا أول، ثم الأهم، ثم الأقدم. */
export function sortTickets<T extends Ticket>(tickets: T[]): T[] {
  const rank = (t: Ticket) => Object.keys(PRIORITIES).indexOf(t.priority ?? "normal");
  const at = (t: Ticket) => t.updated_at ?? t.created_at;
  return tickets.toSorted((a, b) =>
    a.closed || b.closed
      ? Number(a.closed) - Number(b.closed) || at(b).localeCompare(at(a))
      : Number(a.answered ?? false) - Number(b.answered ?? false) || rank(a) - rank(b) || at(a).localeCompare(at(b)));
}
/** حالة التذكرة مثل ما يفهمها المشترك، أو فريق الدعم. */
export function ticketStatus(t: Pick<Ticket, "closed" | "answered" | "assignee">, support = false) {
  if (t.closed) return "انحلّت";
  if (t.answered) return support ? "ننتظر المشترك" : "وصل الرد";
  return support ? "تنتظر ردك" : t.assignee ? "قيد المتابعة" : "وصلتنا";
}
export const TICKET_KINDS = { problem: "مشكلة", question: "سؤال", idea: "اقتراح" } as const;
export type TicketKind = keyof typeof TICKET_KINDS;

export const STATUSES = { active: "مشترك", trial: "في التجربة", ended: "منتهي", suspended: "موقوف" } as const;
export type Status = keyof typeof STATUSES;

export function statusOf(s: Subscriber): Status {
  if (s.suspended) return "suspended";
  if (!s.trial_last_day) return "active"; // بدون مدة: اشترك
  if (s.today > s.trial_last_day) return "ended";
  return s.subscribed ? "active" : "trial";
}

export function statusText(s: Subscriber) {
  if (!s.trial_last_day) return "بدون مدة";
  if (s.today > s.trial_last_day) return s.subscribed ? "انتهى الاشتراك" : "انتهت التجربة";
  return `${s.subscribed ? "مشترك" : "تجربة"} حتى ${s.trial_last_day.replaceAll("-", "/")}`;
}

const between = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
export const daysText = (n: number) => (n === 1 ? "يوم" : n === 2 ? "يومين" : n <= 10 ? `${n} أيام` : `${n} يوماً`);

export type FollowUp = { subscriber: Subscriber; reason: string; message: string };

/** أهم سبب يستدعي التواصل مع المشترك الآن، مع رسالة جاهزة. null إذا أموره ماشية. */
export function followUp(s: Subscriber): FollowUp | null {
  const hi = `السلام عليكم${s.owner_name ? ` ${s.owner_name}` : ""}، معك كاشير جازة.`;
  const due = (reason: string, text: string) => ({ subscriber: s, reason, message: `${hi} ${text}` });
  if (s.suspended) return null;
  const what = s.subscribed ? "اشتراكك" : "تجربتك";
  if (s.trial_last_day) {
    const left = between(s.today, s.trial_last_day);
    if (left < 0) {
      return left >= -30 // بعد شهر ما نلاحقه
        ? due(`انتهى ${s.subscribed ? "اشتراكه" : "وقت تجربته"} قبل ${daysText(-left)}`, `انتهت فترة ${what} في ${s.name}، وبياناتك محفوظة. تبغى نكمل لك الاشتراك؟`)
        : null;
    }
    if (left <= (s.subscribed ? 7 : 3)) {
      const when = left === 0 ? "اليوم" : `بعد ${daysText(left)}`;
      return due(`ينتهي ${s.subscribed ? "اشتراكه" : "وقت تجربته"} ${when}`, `آخر يوم في ${what} (${s.name}) ${when}. تبغى نجدد لك عشان ما يتوقف البيع؟`);
    }
  }
  const age = between(s.created_at.slice(0, 10), s.today);
  if (age >= 1 && (!s.branches || !s.items)) {
    return due(`ما كمّل التجهيز: ${!s.branches ? "بدون فروع" : "بدون خدمات أو منتجات"}`, `لاحظت أن تجهيز ${s.name} ما اكتمل. تحتاج مساعدة في إضافة الفرع والأسعار؟`);
  }
  if (!s.last_sale) return age >= 2 ? due("جهّز النظام وما سجّل أي بيع", `كيف تجربتك مع النظام في ${s.name}؟ تحتاج مساعدة في أول عملية بيع؟`) : null;
  const idle = between(s.last_sale, s.today);
  return idle >= 3 ? due(`ما سجّل بيعاً من ${daysText(idle)}`, `لاحظت أن ${s.name} ما سجّل عمليات من ${daysText(idle)}. واجهتك مشكلة نقدر نساعد فيها؟`) : null;
}

const riyadhMonth = (iso: string) => new Date(Date.parse(iso) + 3 * 3_600_000).toISOString().slice(0, 7);

export function platformStats(subscribers: Subscriber[], payments: SubPayment[], today: string) {
  const count: Record<Status, number> = { active: 0, trial: 0, ended: 0, suspended: 0 };
  for (const s of subscribers) count[statusOf(s)]++;
  const paid = payments.filter((p) => !p.voided);
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - i);
    const month = d.toISOString().slice(0, 7);
    return {
      month,
      income: paid.reduce((sum, p) => sum + (p.paid_on.startsWith(month) ? p.amount : 0), 0),
      joined: subscribers.filter((s) => riyadhMonth(s.created_at) === month).length,
    };
  });
  // التحويل من اللي انحسم أمرهم فقط، والتجارب الجارية ما تدخل
  const converted = subscribers.filter((s) => s.subscribed || !s.trial_last_day).length;
  const decided = converted + subscribers.filter((s) => !s.subscribed && s.trial_last_day && statusOf(s) !== "trial").length;
  const used = subscribers.filter((s) => (s.sales_7 ?? 0) > 0).length;
  // المتكرر شهرياً: آخر دفعة لكل مشترك ساري، مقسومة على شهورها
  const mrr = subscribers
    .filter((s) => s.subscribed && statusOf(s) === "active")
    .reduce((sum, s) => {
      const last = paid.filter((p) => p.org_id === s.id).toSorted((a, b) => b.until.localeCompare(a.until))[0];
      return sum + (last ? last.amount / last.months : 0);
    }, 0);
  return { count, months, mrr: Math.round(mrr), total: paid.reduce((sum, p) => sum + p.amount, 0), converted, decided, used };
}

/** آخر يوم بعد إضافة شهور: 31 يناير + شهر = 28 فبراير */
export function addPeriod(day: string, months: number) {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}
/** الاشتراك الجديد يبدأ بعد آخر يوم باقي له، أو من اليوم إذا انتهى. */
export const startOf = (s: Subscriber) => (s.trial_last_day && s.trial_last_day > s.today ? s.trial_last_day : s.today);

export type MarketerNumbers = { joined: number; paying: number; /** عمولات الدفعات غير الملغاة */ earned: number; paid: number };
export type Marketer = MarketerNumbers & {
  id: string;
  token: string;
  name: string;
  phone: string | null;
  code: string;
  percent: number;
  every_payment: boolean;
  active: boolean;
};
export type Payout = { id: string; marketer_id: string; amount: number; paid_on: string; note: string; voided: boolean };
/** كود المسوّق: يتجاهل الحروف الكبيرة. null إذا غلط */
export const parseCode = (text: string) => (/^[a-z0-9]{3,20}$/.test(text.trim().toLowerCase()) ? text.trim().toLowerCase() : null);
