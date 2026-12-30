"use client";

import { useEffect } from "react";
import { isNoise } from "@/lib/errors";

const sent = new Set<string>();

/** يرسل الخطأ مرة وحدة لكل فتحة صفحة، وبحد 5 عشان ما يثقل جوال المستخدم. */
export function sendError(error: unknown) {
  const { name = "", message = String(error ?? "") } = (error ?? {}) as Partial<Error>;
  const text = `${name && !message.startsWith(name) ? `${name}: ` : ""}${message}`.slice(0, 500);
  if (isNoise(text) || sent.has(text) || sent.size >= 5) return;
  sent.add(text);
  fetch("/client-error", { method: "POST", body: text, keepalive: true }).catch(() => {});
}

export function WatchErrors() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => {
      if (!e.filename || e.filename.startsWith(location.origin)) sendError(e.error ?? e.message);
    };
    const onReject = (e: PromiseRejectionEvent) => sendError(e.reason);
    addEventListener("error", onError);
    addEventListener("unhandledrejection", onReject);
    return () => {
      removeEventListener("error", onError);
      removeEventListener("unhandledrejection", onReject);
    };
  }, []);
  return null;
}
