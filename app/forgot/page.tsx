import type { Metadata } from "next";
import Link from "next/link";
import { whatsappLink } from "@/lib/whatsapp";
import { Field } from "../(app)/manage/_ui/fields";
import { ActionForm } from "../(app)/manage/_ui/form";
import { SUPPORT_WHATSAPP } from "@/lib/contact";
import { forgot } from "./actions";

export const metadata: Metadata = { title: "نسيت كلمة المرور" };

export default async function ForgotPage({ searchParams }: PageProps<"/forgot">) {
  const sent = (await searchParams).sent === "1";
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      {sent ? (
        <section className="grid gap-3 rounded-2xl border border-line bg-white p-4 leading-7">
          <h1 className="text-xl font-bold">وصل طلبك</h1>
          <p role="status">إذا كان البريد مسجلاً عندنا، يوصلك رابط لكلمة مرور جديدة على بريدك، أو من فريق جازة على واتساب جوالك المسجّل.</p>
          <p className="text-muted">شوف البريد غير المرغوب بعد. الرابط يشتغل مرة وحدة ولوقت قصير، فافتحه أول ما يوصل.</p>
          <Link href="/login" className="grid min-h-12 place-items-center rounded-xl bg-action font-bold text-white">
            رجوع لتسجيل الدخول
          </Link>
        </section>
      ) : (
        <ActionForm title="نسيت كلمة المرور" action={forgot} back="/login" submit="أرسل الطلب">
          <Field label="بريدك" name="email" type="email" dir="ltr" autoComplete="username" hint="البريد اللي تدخل به النظام." />
          <p className="rounded-xl bg-page p-3 leading-7">موظف في محل؟ اطلبها من صاحب المحل، ويغيّرها لك من «الموظفون» في دقيقة.</p>
        </ActionForm>
      )}
      <p className="mt-5 text-center">
        <a href={whatsappLink("السلام عليكم، نسيت كلمة المرور في كاشير جازة", SUPPORT_WHATSAPP)} target="_blank" rel="noopener noreferrer" className="font-medium text-action underline">
          كلمنا واتساب
        </a>
      </p>
    </main>
  );
}
