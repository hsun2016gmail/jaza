"use client";

import { useEffect } from "react";

export function ServiceWorker() {
  useEffect(() => {
    // بدونه يشتغل النظام عادي، وتنقص فقط صفحة "ما فيه إنترنت"
    navigator.serviceWorker?.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}
