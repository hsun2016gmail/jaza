"use client";

import { useState } from "react";
import { locate } from "@/lib/locate";
import { attend } from "./actions";

export function AttendButton({ inside }: { inside: boolean }) {
  const [step, setStep] = useState("");
  const [message, setMessage] = useState<{ text: string; bad: boolean }>();
  async function press() {
    setMessage(undefined);
    setStep("نحدد موقعك…");
    try {
      const at = await locate();
      setStep("نسجّل…");
      const problem = await attend(!inside, at.latitude, at.longitude, at.accuracy);
      setMessage({ text: problem || (inside ? "تم تسجيل انصرافك" : "تم تسجيل حضورك"), bad: !!problem });
    } catch (e) {
      const known = e instanceof Error && /[\u0600-\u06ff]/.test(e.message);
      setMessage({ text: known ? (e as Error).message : "ما انحفظ. تأكد من الإنترنت واضغط مرة ثانية.", bad: true });
    }
    setStep("");
  }
  return (
    <>
      <button
        type="button"
        disabled={!!step}
        onClick={press}
        className={`mt-5 min-h-16 w-full rounded-2xl text-xl font-bold text-white disabled:opacity-60 ${inside ? "bg-red-700" : "bg-green-800"}`}
      >
        {step || (inside ? "سجّل انصرافي" : "سجّل حضوري")}
      </button>
      <p role="status" className={`mt-3 font-medium leading-7 empty:hidden ${message?.bad ? "text-red-700" : "text-green-800"}`}>
        {message?.text}
      </p>
    </>
  );
}
