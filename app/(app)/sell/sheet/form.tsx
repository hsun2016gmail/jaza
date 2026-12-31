"use client";

import { startTransition, useActionState, useState } from "react";
import { formatPrice } from "@/lib/money";
import { parseAmounts, SHEET_KINDS, sheetChecks, type SheetLine, type SheetPayment, type SheetRead } from "@/lib/sheet";
import { shrink } from "../../manage/_ui/image-input";
import { Field, Select, TextArea } from "../../manage/_ui/fields";
import { ActionForm, type FormAction } from "../../manage/_ui/form";
import { readPhoto, saveSheet, voidSheet } from "./actions";

type Amounts = Record<SheetPayment, string>;
const EMPTY = { card: "", cash: "", transfer: "" };

export function SheetForm({ branch, barbers, days, live, photo, owner, request }: {
  branch: { id: string; name: string };
  barbers: { id: string; name: string }[];
  days: (readonly [string, string])[];
  /** عمليات مسجلة مباشرة، غير الأوراق */
  live: { barber_id: string; day: string; n: number; total: number }[];
  /** قراءة الصور مفعّلة */
  photo: boolean;
  owner: boolean;
  request: string;
}) {
  const [text, setText] = useState<Amounts>(EMPTY);
  const [image, setImage] = useState("");
  const [read, setRead] = useState<SheetRead | null>(null);
  const [reading, setReading] = useState(false);
  const [open, setOpen] = useState(!photo); // المبالغ تظهر بعد المسح، أو إذا اختار يكتبها
  const [problem, setProblem] = useState("");
  const [barber, setBarber] = useState(barbers.length === 1 ? barbers[0].id : "");
  const [day, setDay] = useState(days[0][0]);
  const [saving] = useState(request); // نفس الرقم لو انعاد الحفظ

  const lines = linesOf(text);
  const total = lines.reduce((n, [, a]) => n + a, 0);
  const already = live.find((l) => l.barber_id === barber && l.day === day);

  async function pick(file: File) {
    setProblem("");
    setRead(null);
    setReading(true);
    const small = await shrink(file, 1600, true, 690_000);
    if (!small) setProblem("ما قدرنا نفتح هذه الصورة. جرّب صورة ثانية");
    else {
      setImage(small);
      const result = await readPhoto(branch.id, small).catch(() => ({ error: "انقطع الاتصال. جرّب مرة ثانية، أو اكتب المبالغ تحت بنفسك" }));
      if ("error" in result) setProblem(result.error);
      else {
        setRead(result.read);
        const of = (k: SheetPayment) => result.read.amounts.filter((a) => a.payment === k).map((a) => a.amount).join(" ");
        setText({ card: of("card"), cash: of("cash"), transfer: of("transfer") });
      }
    }
    setReading(false);
    setOpen(true);
  }

  if (!barbers.length) return <p className="rounded-2xl border border-line bg-white p-4">ما فيه عمال في {branch.name}.</p>;
  return (
    <ActionForm title={`مبيعات اليوم في ${branch.name}`} action={saveSheet.bind(null, branch.id)} back={`/sell?branch=${branch.id}`} submit={lines.length ? `احفظ ${formatPrice(total)}` : "احفظ المبيعات"}>
      <input type="hidden" name="request" value={saving} />
      {photo ? (
        <label className="grid min-h-14 cursor-pointer place-items-center rounded-xl bg-action px-4 text-lg font-bold text-white has-[:focus-visible]:outline-2">
          {reading ? "نقرأ الورقة…" : image ? "امسحها مرة ثانية" : "مسح ضوئي للورقة"}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={reading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) pick(file);
            }}
          />
        </label>
      ) : (
        <p className="rounded-xl bg-page p-3 leading-7">{owner ? "قراءة الصورة تشتغل بعد إضافة مفتاح Claude في إعدادات الموقع. إلى وقتها اكتب المبالغ مرة وحدة." : "اكتب مبالغ الورقة مرة وحدة."}</p>
      )}
      <p role="alert" className="font-medium text-red-700 empty:hidden">
        {problem}
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image && <img src={image} alt="الورقة اللي صوّرتها" className="max-h-96 w-full rounded-xl border border-line object-contain" />}
      {read && <Checks read={read} lines={lines} />}
      {!open && !reading && (
        <button type="button" onClick={() => setOpen(true)} className="min-h-11 font-medium text-action underline">
          أو اكتب المبالغ بيدك
        </button>
      )}
      {open && <AmountFields text={text} onChange={setText} />}
      <Select label="مبيعات مين؟" name="barber" value={barber} onChange={(e) => setBarber(e.target.value)} options={[["", "اختر"], ...barbers.map((b) => [b.id, b.name] as const)]} />
      <Select label="اليوم" name="day" value={day} onChange={(e) => setDay(e.target.value)} options={days} />
      {already && (
        <p className="rounded-xl bg-amber-100 p-3 leading-7">
          مسجّل له مباشرة من شاشة البيع: {formatPrice(already.total)}، عمليات {already.n}. إذا هي نفسها في الورقة، شيلها من المبالغ عشان ما تنحسب مرتين.
        </p>
      )}
      <p className="flex justify-between border-t border-line pt-3 text-xl font-bold">
        <span>الإجمالي</span>
        <span>{formatPrice(total)}</span>
      </p>
    </ActionForm>
  );
}

const linesOf = (text: Amounts) => SHEET_KINDS.flatMap(([k]) => parseAmounts(text[k]).amounts.map((a): SheetLine => [k, a]));

function AmountFields({ text, onChange }: { text: Amounts; onChange: (text: Amounts) => void }) {
  return SHEET_KINDS.map(([k, name]) => {
    const { amounts, bad } = parseAmounts(text[k]);
    return (
      <TextArea
        key={k}
        label={name}
        name={k}
        rows={k === "card" ? 2 : 1}
        dir="ltr"
        value={text[k]}
        onChange={(e) => onChange({ ...text, [k]: e.target.value })}
        placeholder={k === "card" ? "10 15 55 25" : ""}
        hint={bad ? `«${bad}» مو مبلغ` : amounts.length ? `العدد ${amounts.length}، المجموع ${formatPrice(amounts.reduce((a, b) => a + b, 0))}` : k === "card" ? "المبالغ وبينها مسافة" : undefined}
      />
    );
  });
}

/** يقارن المبالغ بالمكتوب في الورقة وبكشف الجهاز، ويتغير مع التعديل. */
function Checks({ read, lines }: { read: SheetRead; lines: SheetLine[] }) {
  return (
    <div role="status" className="grid gap-2">
      <p className="font-medium">قارن المبالغ بالورقة قبل ما تحفظ.</p>
      {sheetChecks(read, lines).map(([ok, line]) => (
        <p key={line} className={`rounded-xl p-3 ${ok ? "bg-green-100" : "bg-amber-100"}`}>
          {line}
        </p>
      ))}
    </div>
  );
}

/** مراجعة المالك لورقة وصلت من الواتساب. */
export function ReviewForm({ title, action, image, read, lines, day, days, others, live }: {
  title: string;
  action: FormAction;
  image: string | null;
  read: SheetRead | null;
  lines: SheetLine[];
  day: string;
  days: { min: string; max: string };
  /** مسجّل لنفس اليوم من أوراق ثانية */
  others: number;
  /** مسجّل لنفس اليوم من شاشة البيع */
  live: number;
}) {
  const [text, setText] = useState<Amounts>(() => {
    const of = (k: SheetPayment) => lines.filter(([p]) => p === k).map(([, a]) => a / 100).join(" ");
    return { card: of("card"), cash: of("cash"), transfer: of("transfer") };
  });
  const now = linesOf(text);
  return (
    <ActionForm title={title} action={action} back="/sell/sheet/whatsapp" submit={`اعتمد ${formatPrice(now.reduce((n, [, a]) => n + a, 0))}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image ? <img src={image} alt="الورقة المرسلة" className="max-h-[32rem] w-full rounded-xl border border-line object-contain" /> : <p className="rounded-xl bg-page p-3">الصورة غير موجودة. تنحفظ 30 يوماً فقط.</p>}
      {read && <Checks read={read} lines={now} />}
      <AmountFields text={text} onChange={setText} />
      <Field label="مبيعات يوم" name="day" type="date" defaultValue={day} {...days} />
      {others > 0 && (
        <label className="flex min-h-11 items-center gap-3 rounded-xl bg-amber-100 p-3 leading-7">
          <input type="checkbox" name="replace" className="size-5 shrink-0" />
          <span>له ورقة ثانية في نفس اليوم بمبلغ {formatPrice(others)}. علّم هنا إذا هذه بدلها، أو اتركه إذا هي زيادة عليها.</span>
        </label>
      )}
      {live > 0 && <p className="rounded-xl bg-amber-100 p-3 leading-7">مسجّل له من شاشة البيع في نفس اليوم {formatPrice(live)}. تأكد أنها مو مكررة في الورقة.</p>}
    </ActionForm>
  );
}

export function VoidSheet({ branch, id }: { branch: string; id: string }) {
  const [state, dispatch, pending] = useActionState(voidSheet.bind(null, branch, id), { error: "" });
  return (
    <details>
      <summary className="grid min-h-11 w-fit cursor-pointer place-items-center text-sm font-medium text-red-700">إلغاء هذه المبيعات</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          if (!pending) startTransition(() => dispatch(form));
        }}
        className="flex flex-wrap items-end gap-2"
      >
        <label className="min-w-0 flex-1 text-sm font-medium">
          سبب الإلغاء
          <input name="reason" autoComplete="off" maxLength={300} className="mt-1 block min-h-11 w-full rounded-xl border border-line px-3 text-base font-normal" />
        </label>
        <button disabled={pending} className="min-h-11 rounded-xl border border-red-700 px-4 font-bold text-red-700 disabled:opacity-60">
          ألغِ كل عملياتها
        </button>
      </form>
      <p role="alert" className="mt-1 font-medium text-red-700 empty:hidden">
        {state.error}
      </p>
    </details>
  );
}
