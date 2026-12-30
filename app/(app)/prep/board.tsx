"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { beep } from "@/lib/beep";
import { notifiedText, type Notified } from "@/lib/pager";
import { hasNew, LATE_MINUTES, waited, type PrepOrder, type PrepQueue } from "@/lib/prep";

const EVERY = 5000;

type Props = {
  branch: { id: string; name: string };
  first: PrepQueue;
  /** بيجر العملاء مفعّل: «جاهز» يمر على الخادم عشان يرسل التنبيه */
  pager: boolean;
  api: { url: string; key: string; token: string };
};

export function Board({ branch, first, pager, api: { url, key, token } }: Props) {
  const router = useRouter();
  const [queue, setQueue] = useState(first);
  const [offline, setOffline] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const [told, setTold] = useState("");
  const [sound, setSound] = useState(false);
  const last = useRef(first);
  const turn = useRef(0); // رد قديم وصل متأخراً ما يمسح الأحدث
  const refreshed = useRef(0);
  const soundOn = useRef(false);
  const audio = useRef<AudioContext | null>(null);

  const call = useCallback(
    async (fn: string, body: object) => {
      const r = await fetch(`${url}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: { apikey: key, authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      if (r.ok) return r;
      // انتهت مدة الدخول أو تغيّرت الصلاحية: الخادم يجدد الجلسة أو يحوّل الموظف. مرة في الدقيقة كحد أقصى
      if (r.status < 500 && Date.now() - refreshed.current > 60_000) {
        refreshed.current = Date.now();
        router.refresh();
      }
      throw new Error(`${fn}: ${r.status}`);
    },
    [url, key, token, router],
  );

  const load = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const next: PrepQueue = await (await call("prep_queue", { p_branch_id: branch.id })).json();
      if (mine !== turn.current) return;
      if (soundOn.current && hasNew(last.current, next)) beep(audio.current);
      last.current = next;
      setQueue(next);
      setOffline(false);
    } catch {
      if (mine === turn.current) setOffline(true);
    }
  }, [call, branch.id]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      if (!document.hidden) await load();
      if (!stopped) timer = setTimeout(tick, EVERY);
    };
    timer = setTimeout(tick, EVERY);
    const back = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [load]);

  // الشاشة ما تنطفي وهي مفتوحة، إذا الجهاز يدعمها
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let gone = false;
    const keep = async () => {
      if (document.hidden) return;
      try {
        lock = await navigator.wakeLock?.request("screen");
        if (gone) void lock?.release();
      } catch {} // توفير الطاقة يمنعها أحياناً
    };
    void keep();
    document.addEventListener("visibilitychange", keep);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", keep);
      void lock?.release();
    };
  }, []);

  async function markReady(o: PrepOrder) {
    if (!pager || o.voided) return call("set_prep", { p_sale_id: o.id, p_ready: true });
    const r = await fetch("/prep/ready", { method: "POST", body: o.id, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`ready: ${r.status}`);
    setTold(notifiedText(o.order_no, (await r.json()) as Notified));
  }

  async function mark(id: string, work: () => Promise<unknown>) {
    setBusy(id);
    setFailed(false);
    setTold("");
    turn.current++;
    try {
      await work();
      await load();
    } catch {
      setFailed(true);
    }
    setBusy("");
  }

  function toggleSound() {
    if (!sound) {
      // المتصفح ما يسمح بالصوت إلا بعد ضغطة
      audio.current ??= new AudioContext();
      void audio.current.resume();
      beep(audio.current);
    }
    soundOn.current = !sound;
    setSound(!sound);
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">
          تحضير {branch.name} <span className="font-normal text-muted">({queue.waiting.length})</span>
        </h1>
        <button
          type="button"
          aria-pressed={sound}
          onClick={toggleSound}
          className="min-h-11 rounded-xl border border-line bg-white px-4 font-medium aria-pressed:border-green-800 aria-pressed:text-green-800"
        >
          {sound ? "صوت التنبيه شغال" : "شغّل صوت التنبيه"}
        </button>
      </div>
      {offline && (
        <p role="alert" className="mt-3 rounded-xl bg-red-700 p-3 font-medium text-white">
          انقطع الاتصال، والطلبات الجديدة ما تظهر الآن. نحاول من جديد…
        </p>
      )}
      {failed && (
        <p role="alert" className="mt-3 rounded-xl border border-red-700 bg-white p-3 font-medium text-red-700">
          ما انحفظ التغيير. اضغط مرة ثانية.
        </p>
      )}
      {told && (
        <p role="status" className="mt-3 rounded-xl border border-line bg-white p-3 font-medium">
          {told}
        </p>
      )}
      {queue.waiting.length === 0 && (
        <p className="mt-6 rounded-2xl border border-line bg-white p-8 text-center text-lg text-muted">ما فيه طلبات تنتظر. الجديد يظهر هنا لحاله.</p>
      )}
      <ul aria-label="الطلبات المنتظرة" className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {queue.waiting.map((o) => (
          <Order key={o.id} order={o} busy={busy === o.id} onDone={() => mark(o.id, () => markReady(o))} />
        ))}
      </ul>
      {queue.ready.length > 0 && (
        <section aria-labelledby="ready" className="mt-8">
          <h2 id="ready" className="font-bold">
            آخر الجاهز
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {queue.ready.map((o) => (
              <li key={o.id} className="flex items-center gap-2 rounded-xl border border-line bg-white ps-4">
                <span className="font-bold">{o.order_no}</span>
                <button
                  type="button"
                  aria-label={`رجّع طلب ${o.order_no} للتحضير`}
                  disabled={busy === o.id}
                  onClick={() => mark(o.id, () => call("set_prep", { p_sale_id: o.id, p_ready: false }))}
                  className="min-h-11 px-3 text-sm font-medium text-action disabled:opacity-50"
                >
                  رجّعه
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Order({ order: o, busy, onDone }: { order: PrepOrder; busy: boolean; onDone: () => void }) {
  const late = !o.voided && o.minutes >= LATE_MINUTES;
  return (
    <li className={`rounded-2xl border-2 bg-white p-4 ${o.voided || late ? "border-red-700" : "border-transparent shadow-sm"}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-3xl font-bold">طلب {o.order_no}</h2>
        <p className={`shrink-0 font-medium ${late ? "text-red-700" : "text-muted"}`}>
          {waited(o.minutes)}
          {late && "، متأخر"}
        </p>
      </div>
      {o.voided && <p className="mt-2 font-bold text-red-700">ملغى، لا تحضّره</p>}
      <ul className={`mt-3 grid gap-3 ${o.voided ? "text-muted line-through" : ""}`}>
        {o.items.map((i) => (
          <li key={`${i.name}${i.options}`} className="flex gap-3 text-lg">
            <span className={`min-w-8 shrink-0 font-bold ${i.qty > 1 ? "text-action" : ""}`}>{i.qty}×</span>
            <span className="min-w-0">
              <span className="block font-bold break-words">{i.name}</span>
              {i.options && <span className="block break-words">{i.options}</span>}
            </span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={busy}
        onClick={onDone}
        aria-label={o.voided ? `أخفِ طلب ${o.order_no}` : `طلب ${o.order_no} جاهز`}
        className={`mt-4 min-h-14 w-full rounded-xl text-lg font-bold disabled:opacity-50 ${o.voided ? "border border-line" : "bg-green-800 text-white"}`}
      >
        {o.voided ? "إخفاء" : "جاهز"}
      </button>
    </li>
  );
}
