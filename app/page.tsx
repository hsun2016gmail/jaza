import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isSignedIn } from "@/lib/auth";
import { parseCode } from "@/lib/hq";
import { SUPPORT_WHATSAPP } from "@/lib/contact";
import { whatsappLink } from "@/lib/whatsapp";
import report from "./_landing/report.webp";
import sell from "./_landing/sell.webp";
import { Logo } from "./logo";

const DESCRIPTION = "سجّل البيع، واعرف مبيعات كل موظف، وتابع فروعك من جوالك. تجربة مجانية 14 يوماً.";

export const metadata: Metadata = {
  title: { absolute: "كاشير جازة للكوفيهات ومحلات الخدمات" },
  description: DESCRIPTION,
  openGraph: {
    title: "كاشير جازة للكوفيهات ومحلات الخدمات",
    description: DESCRIPTION,
    locale: "ar_SA",
    images: [{ url: "/icon-512.png", width: 512, height: 512 }],
  },
};

const FEATURES = [
  ["بيع سريع", "الخدمة أو المنتج، ثم الموظف، ثم كاش أو شبكة أو تحويل. والإجمالي ينحسب لحاله."],
  ["كم باع كل موظف اليوم؟", "تقرير يومي لكل فرع، وفيه مبيعات كل موظف والكاش والشبكة والتحويل."],
  ["أكثر من فرع", "السعر يختلف من فرع لفرع إذا تبغى. الكاشير يشوف فرعه، وأنت تشوف الكل."],
  ["ما ينحذف شيء", "العملية الغلط تنلغي بسبب مكتوب، ويبقى اسم من ألغاها ووقته."],
  ["الرواتب والمصاريف", "راتب ونسبة لكل موظف، وسلف وخصومات، وإيجار ومصاريف. ويطلع لك صافي الشهر."],
  ["شاشة تحضير للباريستا", "الطلب يظهر عند التحضير أول ما يسجله الكاشير، وبضغطة يصير جاهزاً."],
  ["منيو رقمي بالباركود", "العميل يصوّر الباركود ويشوف قائمتك بالصور والأسعار، وتتحدث مع كل تعديل."],
  ["مخزون ينقص لحاله", "حدد مكونات كل منتج، وكل بيعة تنقصها من مخزون فرعها. وننبهك قبل ما يخلص الصنف."],
  ["نظام ولاء", "أختام بعدد الزيارات أو نقاط حسب المبلغ، ومكافآت تحددها أنت. بطاقة العميل على جواله بدون تطبيق."],
  ["إيصال بالواتساب", "ترسله للعميل أو تطبعه. وترسل تقرير اليوم لنفسك بضغطة."],
];

const QUESTIONS = [
  ["وش أحتاج عشان أبدأ؟", "جوال وإنترنت. ما تحتاج جهاز كاشير، وتقدر تضيفه لشاشة جوالك مثل أي تطبيق."],
  ["وش يصير بعد 14 يوماً؟", "يتوقف تسجيل البيع، وتبقى إيصالاتك وتقاريرك متاحة لك. وإذا حبيت تكمل، كلمنا واتساب."],
  ["هل الإيصال فاتورة ضريبية؟", "لا. هو إيصال للعميل فقط، والنظام غير مربوط بهيئة الزكاة والضريبة والجمارك."],
  ["هل يشتغل بدون إنترنت؟", "لا، تسجيل البيع يحتاج إنترنت."],
];

const primary = "grid min-h-13 place-items-center rounded-xl bg-action px-6 text-lg font-bold text-white";

export default async function Landing({ searchParams }: PageProps<"/">) {
  const code = parseCode(String((await searchParams).ref ?? ""));
  const signup = code ? `/signup?ref=${code}` : "/signup"; // جاء من رابط مسوّق
  if (await isSignedIn()) redirect("/home");
  const contact = whatsappLink("السلام عليكم، عندي سؤال عن كاشير جازة", SUPPORT_WHATSAPP);
  return (
    <>
      <header className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4">
        <Logo />
        <p className="flex-1 text-lg font-bold">كاشير جازة</p>
        <Link href="/login" className="grid min-h-11 place-items-center rounded-xl px-3 font-medium text-action">
          تسجيل الدخول
        </Link>
      </header>

      <main>
        <section className="mx-auto grid max-w-5xl items-center gap-8 px-4 pt-6 pb-12 md:grid-cols-2 md:pt-12">
          <div>
            <h1 className="text-4xl leading-snug font-bold text-balance sm:text-5xl sm:leading-snug">
              كاشير محلك من جوالك
            </h1>
            <p className="mt-4 max-w-md text-lg leading-8 text-muted">
              للحلاقة والكوفيهات والمغاسل والصيانة والخياطة وغيرها. سجّل البيع، واعرف مبيعات كل موظف، وتابع كل فروعك.
            </p>
            <Link href={signup} className={`mt-6 sm:inline-grid ${primary}`}>
              ابدأ تجربتك المجانية
            </Link>
            <p className="mt-3 text-muted">14 يوماً مجاناً، وبدون بطاقة بنكية.</p>
          </div>
          <div className="flex justify-center gap-3">
            <Image
              src={sell}
              alt="شاشة البيع في كوفي تجريبي: المنتجات والطلب والإجمالي"
              unoptimized
              priority
              className="h-auto w-[47%] max-w-60 rounded-2xl border border-line"
            />
            <Image
              src={report}
              alt="لوحة المالك: مبيعات اليوم والأسبوع بأرقام تجريبية"
              unoptimized
              priority
              className="mt-10 h-auto w-[47%] max-w-60 self-start rounded-2xl border border-line"
            />
          </div>
        </section>

        <section aria-labelledby="features" className="border-y border-line bg-white">
          <div className="mx-auto max-w-5xl px-4 py-12">
            <h2 id="features" className="text-2xl font-bold">
              وش يسوي لك؟
            </h2>
            <dl className="mt-6 grid gap-x-10 gap-y-7 sm:grid-cols-2">
              {FEATURES.map(([title, text]) => (
                <div key={title}>
                  <dt className="text-lg font-bold">{title}</dt>
                  <dd className="mt-1 leading-7 text-muted">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section aria-labelledby="questions" className="mx-auto max-w-2xl px-4 py-12">
          <h2 id="questions" className="text-2xl font-bold">
            قبل ما تبدأ
          </h2>
          <dl className="mt-6 flex flex-col gap-6">
            {QUESTIONS.map(([question, answer]) => (
              <div key={question}>
                <dt className="font-bold">{question}</dt>
                <dd className="mt-1 leading-7 text-muted">{answer}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-10 grid gap-3 sm:grid-cols-2">
            <Link href={signup} className={primary}>
              ابدأ تجربتك المجانية
            </Link>
            <a
              href={contact}
              target="_blank"
              rel="noopener noreferrer"
              className="grid min-h-13 place-items-center rounded-xl border border-line bg-white px-6 font-medium text-action"
            >
              اسألنا بالواتساب
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-line px-4 py-6 text-center">
        <Link href="/terms" className="inline-grid min-h-11 place-items-center font-medium text-action">
          الشروط والخصوصية
        </Link>
      </footer>
    </>
  );
}
