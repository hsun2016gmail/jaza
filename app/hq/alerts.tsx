"use client";

import { useEffect, useState } from "react";
import { canPush, subscribePush } from "@/lib/push-client";
import { removeDevice, saveDevice, testAlert } from "./alerts-actions";

type State = "loading" | "install" | "unsupported" | "off" | "on" | "denied";

const button = "min-h-11 rounded-xl px-4 font-bold disabled:opacity-60";

type Actions = { save: typeof saveDevice; remove: typeof removeDevice; test: typeof testAlert };
const HQ: Actions = { save: saveDevice, remove: removeDevice, test: testAlert };

async function register(sub: PushSubscription, save: Actions["save"]) {
  const { keys } = sub.toJSON();
  return save(sub.endpoint, keys!.p256dh, keys!.auth);
}

/** تفعيل إشعارات هذا الجهاز. في الآيفون تشتغل من أيقونة جازة في الشاشة الرئيسية فقط. */
export function Alerts({ publicKey, what, page = "JAZA HQ", actions = HQ }: { publicKey: string; what: string; page?: string; actions?: Actions }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    (async () => {
      if (!canPush()) {
        const apple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);
        return setState(apple ? "install" : "unsupported");
      }
      if (Notification.permission === "denied") return setState("denied");
      const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
      if (!sub) return setState("off");
      setState("on");
      await register(sub, actions.save); // لو انمسح الجهاز من القاعدة يرجع
    })().catch(() => setState("unsupported"));
  }, [actions.save]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    await work().catch(() => setMessage("ما ضبط. تأكد من الإنترنت وحاول مرة ثانية"));
    setBusy(false);
  }
  const enable = () =>
    run(async () => {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setState(permission === "denied" ? "denied" : "off");
      const { sub } = await subscribePush(publicKey);
      if (!(await register(sub, actions.save))) {
        await sub.unsubscribe();
        throw new Error("save");
      }
      setState("on");
    });
  const disable = () =>
    run(async () => {
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (sub) {
        await actions.remove(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    });
  const test = () =>
    run(async () => setMessage((await actions.test()) ? "أرسلناه. المفروض يوصلك الآن" : "ما انرسل. أوقف الإشعارات وفعّلها من جديد"));

  if (state === "loading") return null;
  return (
    <section aria-labelledby="alerts" className={`rounded-2xl border bg-white p-4 sm:p-5 lg:col-span-2 ${state === "on" ? "border-line" : "border-action"}`}>
      <h2 id="alerts" className="font-bold">
        {state === "on" ? "الإشعارات شغالة في هذا الجهاز" : "إشعارات الجوال"}
      </h2>
      {state !== "on" && <p className="mt-1 leading-7 text-muted">{what}</p>}
      {state === "install" && (
        <ol className="mt-2 list-decimal ps-5 leading-8">
          <li>افتح هذه الصفحة في Safari، واضغط زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية».</li>
          <li>افتح جازة من الأيقونة الجديدة وسجّل دخولك.</li>
          <li>ارجع لصفحة {page}، ويطلع لك هنا زر التفعيل.</li>
          <li>ما طلع الزر؟ حدّث نظام الآيفون. الإشعارات تحتاج iOS 16.4 أو أحدث.</li>
        </ol>
      )}
      {state === "unsupported" && <p className="mt-2">هذا المتصفح ما يدعم الإشعارات. جرّب Chrome أو Safari.</p>}
      {state === "denied" && <p className="mt-2">الإشعارات مقفلة لجازة في جهازك. افتح إعدادات الجهاز، ثم الإشعارات، ثم جازة أو المتصفح، واسمح بها، وارجع هنا.</p>}
      {(state === "off" || state === "on") && (
        <div className="mt-3 flex flex-wrap gap-2">
          {state === "off" ? (
            <button type="button" disabled={busy} onClick={enable} className={`${button} bg-action text-white`}>
              فعّل الإشعارات
            </button>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={test} className={`${button} border border-line text-action`}>
                أرسل إشعار تجربة
              </button>
              <button type="button" disabled={busy} onClick={disable} className={`${button} border border-line text-muted`}>
                أوقفها
              </button>
            </>
          )}
        </div>
      )}
      <p role="status" className="mt-2 font-medium empty:hidden">
        {message}
      </p>
    </section>
  );
}
