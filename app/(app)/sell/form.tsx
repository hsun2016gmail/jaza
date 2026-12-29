"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { formatPrice } from "@/lib/money";
import type { Words } from "@/lib/activity";
import { discountOf, discountProblem, type Unit } from "@/lib/discount";
import { PAYMENTS, type Payment } from "@/lib/sales";
import { createSale } from "./actions";

type Option = { id: string; name: string };
const NONE: Option = { id: "none", name: "بدون تحديد" };
const MAX = 20; // نفس حد قاعدة البيانات

export function SaleForm({
  branchId,
  services,
  barbers,
  words,
  optional,
  maxDiscount,
}: {
  branchId: string;
  services: (Option & { price: number })[];
  barbers: Option[];
  words: Words;
  /** البيع بدون تحديد الموظف مسموح */
  optional: boolean;
  /** نسبة من 100. صفر = ما يظهر الخصم */
  maxDiscount: number;
}) {
  const workers = optional ? [...barbers, NONE] : barbers;
  const router = useRouter();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [chosen, setChosen] = useState(workers.length === 1 ? workers[0].id : "");
  const [payment, setPayment] = useState<Payment | "">("");
  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountText, setDiscountText] = useState("");
  const [unit, setUnit] = useState<Unit>("amount");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  // نفس الرقم مع إعادة المحاولة فلا تتكرر العملية، ورقم جديد إذا تغيّرت العملية نفسها
  const request = useRef({ content: "", id: "" });

  // الأسعار من الصفحة دائماً، فإذا تحدّثت يتحدّث الإجمالي معها
  const items = services.filter((s) => cart[s.id]).map((s) => ({ ...s, qty: cart[s.id] }));
  const subtotal = items.reduce((sum, s) => sum + s.price * s.qty, 0);
  const discount = discountOpen ? discountOf(discountText, unit, subtotal) : 0;
  const problem = discountProblem(discount, subtotal, maxDiscount);
  const total = problem ? subtotal : subtotal - discount!;
  const barber = workers.some((b) => b.id === chosen) ? chosen : "";

  const change = (id: string, by: number) => {
    setError("");
    setCart((c) => ({ ...c, [id]: Math.min(MAX, Math.max(0, (c[id] ?? 0) + by)) }));
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!items.length) return setError(words.pick);
    if (!barber) return setError(`اختر ${words.the}`);
    if (!payment) return setError("اختر طريقة الدفع");
    if (problem) return setError(problem);

    const sale = {
      branchId,
      barberId: barber === NONE.id ? null : barber,
      payment,
      items: items.map((s) => ({ service_id: s.id, qty: s.qty })),
      total,
      discount: discount!,
    };
    const content = JSON.stringify(sale);
    if (request.current.content !== content) request.current = { content, id: crypto.randomUUID() };
    setError("");
    start(async () => {
      try {
        const result = await createSale({ ...sale, requestId: request.current.id });
        if ("id" in result) return router.push(`/receipts/${result.id}?new=1`);
        setError(result.error);
        if (result.stale) router.refresh();
      } catch {
        setError("انقطع الاتصال. اضغط «إتمام البيع» مرة ثانية بدون تغيير، وما راح تتكرر العملية");
      }
    });
  }

  return (
    <form onSubmit={submit} className="mt-4 flex flex-col gap-6 pb-32">
      <section aria-labelledby="services">
        <h2 id="services" className="font-bold">
          {words.theItem}
        </h2>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s) => {
            const qty = cart[s.id] ?? 0;
            return (
              <li
                key={s.id}
                className={`flex items-center rounded-2xl border bg-white ${qty ? "border-action" : "border-line"}`}
              >
                <button
                  type="button"
                  onClick={() => change(s.id, 1)}
                  className="flex min-h-16 min-w-0 flex-1 items-center justify-between gap-3 px-4 py-2 text-start"
                >
                  <span className="min-w-0 font-medium break-words">{s.name}</span>
                  <span className="shrink-0 font-bold">{formatPrice(s.price)}</span>
                </button>
                {qty > 0 && (
                  <div className="flex shrink-0 items-center gap-2 pe-3">
                    <button
                      type="button"
                      onClick={() => change(s.id, -1)}
                      aria-label={`أنقص ${s.name}`}
                      className="grid size-11 place-items-center rounded-xl border border-line text-xl"
                    >
                      −
                    </button>
                    <output aria-label={`عدد ${s.name}`} className="min-w-5 text-center font-bold">
                      {qty}
                    </output>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {barbers.length > 0 && (
        <Choices
          title={words.the}
          name="barber"
          options={workers}
          value={barber}
          onChange={(v) => {
            setChosen(v);
            setError("");
          }}
        />
      )}
      <Choices
        title="طريقة الدفع"
        name="payment"
        options={Object.entries(PAYMENTS).map(([id, name]) => ({ id, name }))}
        value={payment}
        onChange={(v) => {
          setPayment(v as Payment);
          setError("");
        }}
      />

      {maxDiscount > 0 &&
        (discountOpen ? (
          <section aria-labelledby="discount-title">
            <h2 id="discount-title" className="font-bold">
              الخصم
            </h2>
            <div className="mt-2 flex gap-2">
              <input
                aria-label="قيمة الخصم"
                inputMode="decimal"
                autoComplete="off"
                autoFocus
                value={discountText}
                onChange={(e) => {
                  setDiscountText(e.target.value);
                  setError("");
                }}
                className="min-h-13 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-base"
              />
              <select
                aria-label="نوع الخصم"
                value={unit}
                onChange={(e) => setUnit(e.target.value as Unit)}
                className="min-h-13 rounded-xl border border-line bg-white px-3 text-base"
              >
                <option value="amount">ريال</option>
                <option value="percent">%</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  setDiscountOpen(false);
                  setDiscountText("");
                  setError("");
                }}
                className="min-h-13 rounded-xl px-3 font-medium text-red-700"
              >
                شيله
              </button>
            </div>
            {subtotal > 0 && discountText && (
              <p className={`mt-1 text-sm ${problem ? "text-red-700" : "text-muted"}`}>
                {problem ?? `${formatPrice(subtotal)} ناقص ${formatPrice(discount!)}`}
              </p>
            )}
          </section>
        ) : (
          <button
            type="button"
            onClick={() => setDiscountOpen(true)}
            className="min-h-11 self-start rounded-xl border border-line bg-white px-5 font-medium text-action"
          >
            أضف خصماً
          </button>
        ))}

      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-5xl px-4 py-3">
          <p role="alert" className="mb-2 font-medium text-red-700 empty:hidden">
            {error}
          </p>
          <div className="flex items-center gap-4">
            <p className="shrink-0">
              <span className="block text-sm text-muted">الإجمالي</span>
              <output aria-label="الإجمالي" className="text-xl font-bold">
                {formatPrice(total)}
              </output>
            </p>
            <button
              disabled={pending}
              className="min-h-13 flex-1 rounded-xl bg-action text-lg font-bold text-white disabled:opacity-60"
            >
              {pending ? "جارٍ الحفظ…" : "إتمام البيع"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

function Choices({
  title,
  name,
  options,
  value,
  onChange,
}: {
  title: string;
  name: string;
  options: Option[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <fieldset>
      <legend className="font-bold">{title}</legend>
      <div className="mt-2 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
        {options.map((o) => (
          <label
            key={o.id}
            className="grid min-h-13 cursor-pointer place-items-center rounded-xl border border-line bg-white px-2 text-center font-medium break-words has-checked:border-action has-checked:bg-action has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#0b5cff] sm:px-6"
          >
            <input
              type="radio"
              name={name}
              value={o.id}
              checked={o.id === value}
              onChange={() => onChange(o.id)}
              className="sr-only"
            />
            {o.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
