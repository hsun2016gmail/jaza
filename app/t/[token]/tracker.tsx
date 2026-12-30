"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { beep } from "@/lib/beep";
import { aheadText, READY_TEXT, type PagerView } from "@/lib/pager";
import { canPush, subscribePush } from "@/lib/push-client";
import { ShopLogo } from "../../shop-logo";
import { followOrder } from "./actions";
import { PagerDisc } from "./disc";

const EVERY = 5_000;
/** نبضة البيجر كل 1.8 ثانية مع حركة القرص، وتوقف لحالها بعد دقيقة */
const PULSE = 1_800;
const RING_FOR = 60_000;
type Props = { token: string; first: PagerView; api: { url: string; key: string }; pushKey: string | null };

export function Tracker({ token, first, api: { url, key }, pushKey }: Props) {
  const [order, setOrder] = useState(first);
  const [offline, setOffline] = useState(false);
  /** off: ما فعّل، page: صوت والصفحة مفتوحة، push: إشعار حتى لو قفلها */
  const [alerts, setAlerts] = useState<"off" | "busy" | "page" | "push">("off");
  const [ringing, setRinging] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const status = useRef(first.status);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${url}/rest/v1/rpc/public_pager`, {
        method: "POST",
        headers: { apikey: key, "content-type": "application/json" },
        body: JSON.stringify({ p_token: token }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!r.ok) throw new Error();
      const next: PagerView | null = await r.json();
      setOffline(false);
      if (!next) return;
      if (next.status !== status.current) setRinging(next.status === "ready");
      status.current = next.status;
      setOrder(next);
    } catch {
      setOffline(true);
    }
  }, [url, key, token]);

  useEffect(() => {
    // الموظف قد يرجّع الطلب للتحضير، فنستمر بعد «جاهز» بفترة أطول
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const next = () => (timer = setTimeout(tick, status.current === "waiting" ? EVERY : EVERY * 4));
    const tick = async () => {
      if (!document.hidden || audio.current) await load();
      if (!stopped) next();
    };
    next();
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

  // مثل جهاز البيجر: يهتز ويرن لين يوقفه العميل
  useEffect(() => {
    if (!ringing) return;
    const pulse = () => {
      beep(audio.current, [[0, 880], [0.2, 1175], [0.4, 1568], [0.6, 1175], [0.8, 1568]]);
      navigator.vibrate?.([450, 100, 450]); // الآيفون ما يسمح للصفحات بالاهتزاز
    };
    pulse();
    const timer = setInterval(pulse, PULSE);
    const limit = setTimeout(() => setRinging(false), RING_FOR);
    return () => {
      clearInterval(timer);
      clearTimeout(limit);
      navigator.vibrate?.(0);
    };
  }, [ringing]);

  // بعد التفعيل الشاشة ما تنطفي وهو ينتظر، إذا الجهاز يدعمها
  const awake = alerts !== "off" && order.status === "waiting";
  useEffect(() => {
    if (!awake) return;
    let lock: WakeLockSentinel | undefined;
    let gone = false;
    const keep = async () => {
      if (document.hidden) return;
      try {
        lock = await navigator.wakeLock?.request("screen");
        if (gone) void lock?.release();
      } catch {}
    };
    void keep();
    document.addEventListener("visibilitychange", keep);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", keep);
      void lock?.release();
    };
  }, [awake]);

  async function enable() {
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume();
      beep(audio.current);
      navigator.vibrate?.(300); // يحس العميل أنه اشتغل
    } catch {}
    setAlerts("busy");
    let push = false;
    try {
      if (pushKey && canPush() && (await Notification.requestPermission()) === "granted") {
        const { sub, p256dh, auth } = await subscribePush(pushKey);
        push = await followOrder(token, sub.endpoint, p256dh, auth);
      }
    } catch {} // يبقى الصوت والصفحة مفتوحة
    setAlerts(push ? "push" : "page");
  }

  const ready = order.status === "ready";
  return (
    <main className={`grid min-h-dvh place-items-center px-4 py-8 text-center ${ready ? "bg-green-800 text-white" : ""}`}>
      <div className="w-full max-w-sm">
        {order.logo_id && <ShopLogo id={order.logo_id} className="mx-auto mb-3 size-20 rounded-2xl bg-white p-1" />}
        <p className="text-lg font-bold break-words">{order.name}</p>
        <p className={ready ? "" : "text-muted"}>{order.branch}</p>
        <p className="mt-5 font-medium">رقم طلبك</p>
        <PagerDisc number={order.order_no} state={ringing ? "ringing" : order.status === "waiting" ? "waiting" : "still"} />
        <div role="status" className="mt-4">
          {ready && (
            <>
              <h1 className="text-3xl font-bold">طلبك جاهز</h1>
              <p className="mt-2 text-xl break-words">{order.message || READY_TEXT}</p>
            </>
          )}
          {order.status === "voided" && (
            <>
              <h1 className="text-2xl font-bold text-red-700">هذا الطلب ملغى</h1>
              <p className="mt-2">إذا عندك استفسار راجع الكاشير.</p>
            </>
          )}
          {order.status === "waiting" && (
            <>
              <h1 className="text-2xl font-bold">جاري التحضير</h1>
              <p className="mt-2 text-muted">
                {aheadText(order.ahead)}
                {order.usual && `، والتجهيز عادةً ${order.usual} د تقريباً`}
              </p>
            </>
          )}
        </div>
        {ringing && (
          <button type="button" onClick={() => setRinging(false)} className="mt-6 min-h-14 w-full rounded-xl bg-white text-lg font-bold text-green-900">
            وصلت، أوقف التنبيه
          </button>
        )}
        {order.status === "waiting" && (
          <div className="mt-6">
            {alerts === "off" || alerts === "busy" ? (
              <>
                <button type="button" disabled={alerts === "busy"} onClick={enable} className="min-h-14 w-full rounded-xl bg-action text-lg font-bold text-white disabled:opacity-60">
                  نبّهني لما يجهز
                </button>
                <p className="mt-2 text-sm text-muted">نستخدمها لهذا الطلب فقط.</p>
              </>
            ) : (
              <p role="alert" className="rounded-2xl border border-line bg-white p-4 leading-7 font-medium">
                {alerts === "push"
                  ? "تم. يهتز جوالك ويوصلك إشعار لما يجهز طلبك، حتى لو قفلت الصفحة."
                  : "تم. خلّ هذه الصفحة مفتوحة قدامك، ويطلع صوت أول ما يجهز طلبك. تأكد أن جوالك مو صامت."}
              </p>
            )}
          </div>
        )}
        {offline && <p className="mt-6 rounded-xl bg-red-700 p-3 font-medium text-white">انقطع الاتصال. نحاول من جديد…</p>}
      </div>
    </main>
  );
}
