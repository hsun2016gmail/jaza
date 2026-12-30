"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { notifiedText, type Notified } from "@/lib/pager";

/** «جاهز» من شاشة الإيصال، للي يجهّز الطلب بنفسه بدون شاشة تحضير. */
export function ReadyButton({ id, orderNo, ready }: { id: string; orderNo: number; ready: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function mark() {
    setBusy(true);
    try {
      const r = await fetch("/prep/ready", { method: "POST", body: id });
      if (!r.ok) throw new Error();
      setMessage(notifiedText(orderNo, (await r.json()) as Notified));
      router.refresh();
    } catch {
      setMessage("ما انحفظ. تأكد من الإنترنت واضغط مرة ثانية.");
    }
    setBusy(false);
  }
  return (
    <>
      {ready ? (
        <p className="mt-3 font-bold text-green-800">الطلب جاهز</p>
      ) : (
        <button type="button" disabled={busy} onClick={mark} className="mt-3 min-h-12 w-full rounded-xl bg-green-800 font-bold text-white disabled:opacity-50">
          الطلب جاهز، نبّه العميل
        </button>
      )}
      <p role="status" className="mt-2 font-medium empty:hidden">
        {message}
      </p>
    </>
  );
}
