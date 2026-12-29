import { useRef, useState } from "react";
import { hasReward, type Card } from "@/lib/loyalty";
import { formatPrice } from "@/lib/money";
import { whatsappNumber } from "@/lib/whatsapp";
import { Stamps } from "../stamps";
import { findCustomer } from "./actions";

export type Customer = { phone: string; name: string; redeem: boolean; card: Card | null };
export const NOBODY: Customer = { phone: "", name: "", redeem: false, card: null };
const input = "min-h-12 w-full min-w-0 rounded-xl border border-line bg-white px-3 text-base";

/** جوال العميل ورصيده. البحث يبدأ لحاله أول ما يكتمل الرقم. */
export function CustomerBox({ value, onChange }: { value: Customer; onChange: (c: Customer) => void }) {
  const [status, setStatus] = useState<"" | "loading" | "new" | "failed">("");
  const last = useRef("");

  async function type(phone: string) {
    onChange({ ...NOBODY, phone });
    setStatus("");
    const number = whatsappNumber(phone) ?? "";
    last.current = number;
    if (!number) return;
    setStatus("loading");
    const card = await findCustomer(number).catch(() => undefined);
    if (last.current !== number) return; // تغيّر الرقم أثناء البحث
    setStatus(card === undefined ? "failed" : card ? "" : "new");
    if (card) onChange({ ...NOBODY, phone, card });
  }

  const card = value.card;
  return (
    <section aria-labelledby="customer-title">
      <h2 id="customer-title" className="font-bold">
        العميل (اختياري)
      </h2>
      <input
        aria-label="جوال العميل"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        dir="ltr"
        placeholder="05xxxxxxxx"
        value={value.phone}
        onChange={(e) => type(e.target.value)}
        className={`mt-2 ${input}`}
      />
      <p role="status" className="mt-1 text-sm text-muted empty:hidden">
        {status === "loading" && "نبحث عن بطاقته…"}
        {status === "failed" && "ما قدرنا نقرأ رصيده الآن. تقدر تكمل البيع وينحسب له الختم."}
      </p>
      {status === "new" && (
        <div className="mt-2">
          <input
            aria-label="اسم العميل (اختياري)"
            placeholder="اسم العميل (اختياري)"
            maxLength={100}
            autoComplete="off"
            value={value.name}
            onChange={(e) => onChange({ ...value, name: e.target.value })}
            className={input}
          />
          <p className="mt-1 text-sm text-muted">عميل جديد. سجّل رقمه بعد موافقته.</p>
        </div>
      )}
      {card && (
        <div className="mt-2 rounded-xl border border-line bg-white p-3">
          <p className="mb-2 font-medium break-words">{card.name || "عميل مسجّل"}</p>
          {card.every > 0 && <Stamps stamps={card.stamps} every={card.every} />}
          {hasReward(card) && (
            <button
              type="button"
              aria-pressed={value.redeem}
              onClick={() => onChange({ ...value, redeem: !value.redeem })}
              className="mt-3 min-h-12 w-full rounded-xl border-2 border-green-800 px-3 font-bold text-green-800 aria-pressed:bg-green-800 aria-pressed:text-white"
            >
              {value.redeem ? "✓ المكافأة مستخدمة" : `استخدم المكافأة: ${card.reward ? `${card.reward}، ` : ""}خصم حتى ${formatPrice(card.value)}`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
