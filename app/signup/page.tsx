import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isSignedIn } from "@/lib/auth";
import { parseCode } from "@/lib/hq";
import { ACTIVITY_OPTIONS } from "@/lib/activity";
import { Field, Select } from "../(app)/manage/_ui/fields";
import { ActionForm } from "../(app)/manage/_ui/form";
import { signup } from "./actions";

export const metadata: Metadata = { title: "تجربة مجانية" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const code = parseCode(String((await searchParams).ref ?? ""));
  if (await isSignedIn()) redirect("/home");
  return (
    <main className="px-4 py-8">
      <ActionForm title="تجربة مجانية 14 يوماً" action={signup} back="/" submit="ابدأ التجربة">
        <Select label="النشاط" name="activity" defaultValue="" options={[["", "اختر نشاطك"], ...ACTIVITY_OPTIONS]} />
        <Field label="اسم المنشأة" name="salon" autoComplete="organization" />
        <Field label="اسمك" name="owner" autoComplete="name" />
        <Field label="جوالك" name="phone" type="tel" dir="ltr" autoComplete="tel" placeholder="05xxxxxxxx" />
        <Field label="بريدك" name="email" type="email" dir="ltr" autoComplete="username" hint="تدخل به النظام." />
        <Field
          label="كلمة المرور"
          name="password"
          type="password"
          dir="ltr"
          autoComplete="new-password"
          hint="8 أحرف أو أكثر. احفظها عندك."
        />
        {code && (
          <>
            <input type="hidden" name="ref" value={code} />
            <p className="text-sm text-muted">
              دعوة بكود: <bdi className="font-bold">{code}</bdi>
            </p>
          </>
        )}
        {/* فخ للتسجيل الآلي: ما يظهر للناس */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
        <p className="text-sm leading-6 text-muted">
          بالتسجيل توافق على{" "}
          <Link href="/terms" className="font-medium text-action underline">
            الشروط والخصوصية
          </Link>
          .
        </p>
      </ActionForm>
      <p className="mt-5 text-center">
        عندك حساب؟{" "}
        <Link href="/login" className="font-medium text-action underline">
          سجّل دخولك
        </Link>
      </p>
    </main>
  );
}
