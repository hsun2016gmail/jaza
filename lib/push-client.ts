const bytes = (key: string) => Uint8Array.from(atob(key.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

export const canPush = () => "PushManager" in window && "Notification" in window && !!navigator.serviceWorker;

/** يسجّل هذا المتصفح في خدمة الإشعارات. الإذن لازم يكون موجوداً. */
export async function subscribePush(publicKey: string) {
  const { pushManager } = await navigator.serviceWorker.ready;
  const sub = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
  const { p256dh, auth } = sub.toJSON().keys!;
  return { sub, p256dh, auth };
}
