"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { formatPrice } from "@/lib/money";
import type { Words } from "@/lib/activity";
import { discountOf, discountProblem, type Unit } from "@/lib/discount";
import { lineKey, priceLine, type Line, type Priced } from "@/lib/options";
import { PAYMENTS, type Payment } from "@/lib/sales";
import { createSale } from "./actions";
import { Customize } from "./customize";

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
  services: Priced[];
  barbers: Option[];
  words: Words;
  /** البيع بدون تحديد الموظف مسموح */
  optional: boolean;
  /** نسبة من 100. صفر = ما يظهر الخصم */
  maxDiscount: number;
}) {
  const workers = optional ? [...barbers, NONE] : barbers;
  const router = useRouter();
  const [cart, setCart] = useState<Line[]>([]);
  const [category, setCategory] = useState<string | null>(null);
  const [open, setOpen] = useState(""); // المنتج اللي نختار نوعه وإضافاته الآن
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
  const items = cart.flatMap((line) => priceLine(line, services) ?? []);
  const subtotal = items.reduce((sum, s) => sum + s.price * s.line.qty, 0);
  const discount = discountOpen ? discountOf(discountText, unit, subtotal) : 0;
  const problem = discountProblem(discount, subtotal, maxDiscount);
  const total = problem ? subtotal : subtotal - discount!;
  const barber = workers.some((b) => b.id === chosen) ? chosen : "";

  const categories = [...new Set(services.map((s) => s.category))].sort((a, b) => (a ? (b ? a.localeCompare(b, "ar") : -1) : 1));
  const shown = category !== null && categories.includes(category) ? services.filter((s) => s.category === category) : services;
  // قائمة الطلب تظهر لما يكون فيه اختيارات أو تصنيفات تخفي بعض المختار
  const detailed = categories.length > 1 || services.some((s) => s.sizes.length || s.extras.length);

  const change = (line: Omit<Line, "qty">, by: number) => {
    setError("");
    setCart((c) => {
      const key = lineKey(line);
      const now = c.find((l) => lineKey(l) === key);
      if (!now) return by > 0 ? [...c, { ...line, qty: by }] : c;
      const qty = Math.min(MAX, now.qty + by);
      return qty > 0 ? c.map((l) => (l === now ? { ...l, qty } : l)) : c.filter((l) => l !== now);
    });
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
      items: items.map(({ line }) => ({ service_id: line.id, qty: line.qty, ...(line.size && { size: line.size }), ...(line.extras.length && { extras: line.extras }) })),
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
        {categories.length > 1 && (
          <div role="group" aria-label="التصنيف" className="mt-2 flex flex-wrap gap-2">
            {[null, ...categories].map((c) => (
              <button
                key={c ?? "all"}
                type="button"
                aria-pressed={c === category}
                onClick={() => setCategory(c)}
                className="min-h-11 rounded-xl border border-line bg-white px-4 font-medium aria-pressed:border-action aria-pressed:bg-action aria-pressed:text-white"
              >
                {c === null ? "الكل" : c || "أخرى"}
              </button>
            ))}
          </div>
        )}
        <ul className="mt-2 grid items-start gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((s) => {
            const plain = { id: s.id, size: "", extras: [] };
            const custom = s.sizes.length > 0 || s.extras.length > 0;
            const qty = items.reduce((sum, i) => sum + (i.line.id === s.id ? i.line.qty : 0), 0);
            return (
              <li key={s.id} className={`rounded-2xl border bg-white ${qty ? "border-action" : "border-line"}`}>
                <div className="flex items-center">
                  <button
                    type="button"
                    aria-expanded={custom ? open === s.id : undefined}
                    onClick={() => (custom ? setOpen(open === s.id ? "" : s.id) : change(plain, 1))}
                    className="flex min-h-16 min-w-0 flex-1 items-center justify-between gap-3 px-4 py-2 text-start"
                  >
                    <span className="min-w-0 font-medium break-words">{s.name}</span>
                    <span className="shrink-0 font-bold">
                      {s.sizes.length > 1 && <span className="text-sm font-normal text-muted">من </span>}
                      {formatPrice(s.price + (s.sizes.length ? Math.min(...s.sizes.map((x) => x.price)) : 0))}
                    </span>
                  </button>
                  {qty > 0 && (
                    <div className="flex shrink-0 items-center gap-2 pe-3">
                      {!detailed && <Step label={`أنقص ${s.name}`} sign="−" onClick={() => change(plain, -1)} />}
                      <output aria-label={`عدد ${s.name}`} className="min-w-5 text-center font-bold">
                        {qty}
                      </output>
                    </div>
                  )}
                </div>
                {open === s.id && custom && (
                  <Customize
                    product={s}
                    onAdd={(line) => {
                      change(line, 1);
                      setOpen("");
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {detailed && items.length > 0 && (
        <section aria-labelledby="order" className="rounded-2xl border border-line bg-white p-4">
          <h2 id="order" className="font-bold">
            الطلب
          </h2>
          <ul className="divide-y divide-line">
            {items.map(({ line, name, price }) => {
              const options = [line.size, ...line.extras].filter(Boolean).join("، ");
              const full = options ? `${name} (${options})` : name;
              return (
                <li key={lineKey(line)} className="flex items-center justify-between gap-3 py-3">
                  <span className="min-w-0">
                    <span className="block font-medium break-words">{name}</span>
                    {options && <span className="block text-sm break-words text-muted">{options}</span>}
                    <span className="block text-sm">{formatPrice(price * line.qty)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <Step label={`أنقص ${full}`} sign="−" onClick={() => change(line, -1)} />
                    <span className="min-w-5 text-center font-bold">{line.qty}</span>
                    <Step label={`زد ${full}`} sign="+" onClick={() => change(line, 1)} />
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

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

function Step({ label, sign, onClick }: { label: string; sign: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid size-11 place-items-center rounded-xl border border-line text-xl"
    >
      {sign}
    </button>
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
