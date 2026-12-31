import type { Metadata } from "next";
import Link from "next/link";
import { Field } from "../(app)/manage/_ui/fields";
import { ActionForm } from "../(app)/manage/_ui/form";
import { reset } from "./actions";

export const metadata: Metadata = { title: "كلمة مرور جديدة", referrer: "no-referrer", robots: { index: false } };

/** فتح الصفحة ما يستهلك الرابط، لأن الواتساب والبريد يفتحون الروابط قبل صاحبها. */
export default async function ResetPage({ searchParams }: PageProps<"/reset">) {
  const { token } = await searchParams;
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      {typeof token === "string" && /^[\w-]{20,200}$/.test(token) ? (
        <ActionForm title="كلمة مرور جديدة" action={reset.bind(null, token)} back="/login" submit="احفظ وادخل">
          <Field label="كلمة المرور الجديدة" name="password" type="password" dir="ltr" autoComplete="new-password" hint="8 أحرف أو أكثر." />
          <Field label="اكتبها مرة ثانية" name="again" type="password" dir="ltr" autoComplete="new-password" />
        </ActionForm>
      ) : (
        <p className="rounded-2xl border border-line bg-white p-4">الرابط ناقص. افتحه كاملاً من الرسالة.</p>
      )}
      <p className="mt-5 text-center">
        <Link href="/forgot" className="font-medium text-action underline">
          اطلب رابطاً جديداً
        </Link>
      </p>
    </main>
  );
}
