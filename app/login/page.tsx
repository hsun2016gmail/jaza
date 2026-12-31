import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isSignedIn } from "@/lib/auth";
import { Logo } from "../logo";
import { ForgetDevice } from "./forget-device";
import { LoginForm } from "./form";

export const metadata: Metadata = { title: "تسجيل الدخول" };

export default async function LoginPage() {
  if (await isSignedIn()) redirect("/home");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-3">
        <Logo />
        <div>
          <h1 className="text-2xl font-bold">كاشير جازة</h1>
          <p className="text-muted">سجّل دخولك لتبدأ</p>
        </div>
      </div>
      <LoginForm />
      <Link href="/forgot" className="-mt-2 grid min-h-11 place-items-center font-medium text-action underline">
        نسيت كلمة المرور؟
      </Link>
      <ForgetDevice />
      <p className="text-center">
        ما عندك حساب؟{" "}
        <Link href="/signup" className="font-medium text-action underline">
          ابدأ تجربة مجانية
        </Link>
      </p>
    </main>
  );
}
