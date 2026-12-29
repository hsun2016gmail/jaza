"use client";

import { useState } from "react";
import { whatsappLink, whatsappNumber } from "@/lib/whatsapp";

export function SendReceipt({ text, customer }: { text: string; customer?: string }) {
  const [phone, setPhone] = useState(customer ? `+${customer}` : "");
  const [error, setError] = useState("");
  const number = phone.trim() ? whatsappNumber(phone) : "";

  return (
    <div className="mt-2 rounded-2xl border border-line bg-white p-4 print:hidden">
      <label htmlFor="phone" className="font-medium">
        جوال العميل (اختياري)
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="phone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          dir="ltr"
          placeholder="05xxxxxxxx"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            setError("");
          }}
          aria-describedby="phone-note"
          className="min-h-12 w-full min-w-0 flex-1 rounded-xl border border-line px-3 text-base"
        />
        <a
          href={whatsappLink(text, number ?? "")}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            if (number !== null) return;
            e.preventDefault();
            setError("رقم الجوال غير صحيح. اكتبه مثل 0501234567");
          }}
          className="grid min-h-12 shrink-0 place-items-center rounded-xl border border-line px-4 font-medium text-action"
        >
          إرسال بالواتساب
        </a>
      </div>
      <p role="alert" className="mt-2 font-medium text-red-700 empty:hidden">
        {error}
      </p>
      <p id="phone-note" className="mt-2 text-sm text-muted">
        {customer ? "رقم العميل من بطاقة الولاء." : "الرقم يفتح محادثة العميل فقط، وما ينحفظ في النظام."}
      </p>
    </div>
  );
}
