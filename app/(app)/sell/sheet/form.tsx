"use client";

import { startTransition, useActionState, useState } from "react";
import { formatPrice } from "@/lib/money";
import { parseAmounts, type SheetPayment, type SheetRead } from "@/lib/sheet";
import { shrink } from "../../manage/_ui/image-input";
import { Select, TextArea } from "../../manage/_ui/fields";
import { ActionForm } from "../../manage/_ui/form";
import { readPhoto, saveSheet, voidSheet } from "./actions";

const KINDS: [SheetPayment, string][] = [["card", "شبكة"], ["cash", "كاش"], ["transfer", "تحويل"]];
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
  const [text, setText] = useState<Record<SheetPayment, string>>(EMPTY);
  const [image, setImage] = useState("");
  const [read, setRead] = useState<SheetRead | null>(null);
  const [reading, setReading] = useState(false);
  const [open, setOpen] = useState(!photo); // المبالغ تظهر بعد المسح، أو إذا اختار يكتبها
  const [problem, setProblem] = useState("");
  const [barber, setBarber] = useState(barbers.length === 1 ? barbers[0].id : "");
  const [day, setDay] = useState(days[0][0]);
  const [saving] = useState(request); // نفس الرقم لو انعاد الحفظ

  const parsed = Object.fromEntries(KINDS.map(([k]) => [k, parseAmounts(text[k])])) as Record<SheetPayment, ReturnType<typeof parseAmounts>>;
  const sum = (k: SheetPayment) => parsed[k].amounts.reduce((a, b) => a + b, 0);
  const [count, total] = [KINDS.reduce((n, [k]) => n + parsed[k].amounts.length, 0), KINDS.reduce((n, [k]) => n + sum(k), 0)];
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
    <ActionForm title={`مبيعات اليوم في ${branch.name}`} action={saveSheet.bind(null, branch.id)} back={`/sell?branch=${branch.id}`} submit={count ? `احفظ ${formatPrice(total)}` : "احفظ المبيعات"}>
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
      {read && <Checks read={read} card={sum("card")} cards={parsed.card.amounts.length} total={total} />}
      {!open && !reading && (
        <button type="button" onClick={() => setOpen(true)} className="min-h-11 font-medium text-action underline">
          أو اكتب المبالغ بيدك
        </button>
      )}
      {open && KINDS.map(([k, name]) => (
        <TextArea
          key={k}
          label={name}
          name={k}
          rows={k === "card" ? 2 : 1}
          dir="ltr"
          value={text[k]}
          onChange={(e) => setText({ ...text, [k]: e.target.value })}
          placeholder={k === "card" ? "10 15 55 25" : ""}
          hint={parsed[k].bad ? `«${parsed[k].bad}» مو مبلغ` : parsed[k].amounts.length ? `العدد ${parsed[k].amounts.length}، المجموع ${formatPrice(sum(k))}` : k === "card" ? "المبالغ وبينها مسافة" : undefined}
        />
      ))}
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

/** يقارن المبالغ بالمكتوب في الورقة وبكشف الجهاز، ويتغير مع التعديل. */
function Checks({ read, card, cards, total }: { read: SheetRead; card: number; cards: number; total: number }) {
  const unsure = read.amounts.filter((a) => !a.sure).map((a) => a.amount);
  const { terminal, written } = read;
  const lines: [boolean, string][] = [];
  if (terminal) {
    const same = Math.round(terminal.total * 100) === card && terminal.count === cards;
    lines.push([same, `كشف الجهاز ${formatPrice(Math.round(terminal.total * 100))}، عمليات ${terminal.count}: ${same ? "مطابق للشبكة" : `والشبكة هنا ${formatPrice(card)}، عمليات ${cards}`}`]);
  }
  if (written !== null) {
    const same = Math.round(written * 100) === total;
    lines.push([same, `المكتوب في الورقة ${formatPrice(Math.round(written * 100))}: ${same ? "مطابق للإجمالي" : `والمجموع هنا ${formatPrice(total)}`}`]);
  }
  if (unsure.length) lines.push([false, `ما تأكدنا من: ${unsure.join("، ")}`]);
  return (
    <div role="status" className="grid gap-2">
      <p className="font-medium">قارن المبالغ بالورقة قبل ما تحفظ.</p>
      {lines.map(([ok, line]) => (
        <p key={line} className={`rounded-xl p-3 ${ok ? "bg-green-100" : "bg-amber-100"}`}>
          {line}
        </p>
      ))}
    </div>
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
