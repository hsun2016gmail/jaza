import type { Metadata } from "next";
import { Logo } from "../logo";
import { LogoutButton } from "../logout-button";

export const metadata: Metadata = { title: "لا توجد صلاحية" };

export default function NoAccess() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 px-4 py-10">
      <Logo />
      <h1 className="text-2xl font-bold">حسابك غير مفعّل</h1>
      <p className="leading-7">الحساب موقوف أو غير مربوط بصالون. تواصل مع المالك لتفعيله.</p>
      <LogoutButton />
    </main>
  );
}
