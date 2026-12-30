"use client";

import { useState } from "react";
import { locate } from "@/lib/locate";
import { attend, stepOut } from "./actions";

type Kind = "in" | "out" | "away" | "back";
const LOOK: Record<Kind, { name: string; done: string; style: string }> = {
  in: { name: "سجّل حضوري", done: "تم تسجيل حضورك", style: "bg-green-800 text-white" },
  out: { name: "سجّل انصرافي", done: "تم تسجيل انصرافك", style: "bg-red-700 text-white" },
  away: { name: "طالع مؤقتاً", done: "تم. اضغط «رجعت» لما ترجع", style: "border-2 border-action bg-white text-action" },
  back: { name: "رجعت", done: "تم تسجيل رجوعك", style: "bg-green-800 text-white" },
};

export function AttendButtons({ kinds }: { kinds: Kind[] }) {
  const [step, setStep] = useState<{ kind: Kind; text: string }>();
  const [message, setMessage] = useState<{ text: string; bad: boolean }>();
  async function press(kind: Kind) {
    setMessage(undefined);
    setStep({ kind, text: "نحدد موقعك…" });
    try {
      // الخروج المؤقت ما يتعطل إذا الموقع مقفل
      const c = kind === "away" ? await locate().catch(() => null) : await locate();
      setStep({ kind, text: "نسجّل…" });
      const at = c && { lat: c.latitude, lng: c.longitude, accuracy: c.accuracy };
      const problem = kind === "away" || kind === "back" ? await stepOut(kind === "away", at) : await attend(kind === "in", at!.lat, at!.lng, at!.accuracy);
      setMessage({ text: problem || LOOK[kind].done, bad: !!problem });
    } catch (e) {
      const known = e instanceof Error && /[\u0600-\u06ff]/.test(e.message);
      setMessage({ text: known ? (e as Error).message : "ما انحفظ. تأكد من الإنترنت واضغط مرة ثانية.", bad: true });
    }
    setStep(undefined);
  }
  return (
    <>
      <div className="mt-5 grid gap-3">
        {kinds.map((kind) => (
          <button key={kind} type="button" disabled={!!step} onClick={() => press(kind)} className={`min-h-16 w-full rounded-2xl text-xl font-bold disabled:opacity-60 ${LOOK[kind].style}`}>
            {step?.kind === kind ? step.text : LOOK[kind].name}
          </button>
        ))}
      </div>
      <p role="status" className={`mt-3 font-medium leading-7 empty:hidden ${message?.bad ? "text-red-700" : "text-green-800"}`}>
        {message?.text}
      </p>
    </>
  );
}
