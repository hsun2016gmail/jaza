"use client";

import { useEffect } from "react";

/** اللي طلع من حسابه ما توصله إشعارات الإدارة على هذا الجهاز. */
export function ForgetDevice() {
  useEffect(() => {
    navigator.serviceWorker
      ?.getRegistration()
      .then((r) => r?.pushManager?.getSubscription())
      .then((sub) => sub?.unsubscribe())
      .catch(() => {});
  }, []);
  return null;
}
