import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { isSignedIn } from "@/lib/auth";
import { parseCode } from "@/lib/hq";
import { SUPPORT_WHATSAPP } from "@/lib/contact";
import { whatsappLink } from "@/lib/whatsapp";
import { formatPrice } from "@/lib/money";
import { PLANS, planPrice, type Plan } from "@/lib/plans";
import { Icon, type IconName } from "./(app)/icons";
import attend from "./_landing/attend.webp";
import report from "./_landing/report.webp";
import sell from "./_landing/sell.webp";
import { Logo } from "./logo";
import { PagerDisc } from "./t/[token]/disc";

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

const FEATURES: { title: string; items: [IconName, string, string][] }[] = [
  {
    title: "تبيع أسرع",
    items: [
      ["sell", "بيع بضغطات", "المنتج أو الخدمة، ثم كاش أو شبكة أو تحويل. والإجمالي ينحسب لحاله."],
      ["cup", "شاشة تحضير", "الطلب يظهر عند الباريستا أول ما يسجله الكاشير، وبضغطة يصير جاهزاً."],
      ["qr", "منيو بالباركود", "العميل يصوّر الباركود ويشوف قائمتك بالصور والأسعار، وتتحدث مع كل تعديل."],
      ["receipt", "إيصال بالواتساب", "ترسله للعميل أو تطبعه، وعليه شعارك وبيانات محلك."],
    ],
  },
  {
    title: "تعرف كل شي عن محلك",
    items: [
      ["report", "تقرير كل يوم", "مبيعات كل فرع وكل موظف، والكاش والشبكة والتحويل. وترسله لنفسك بضغطة."],
      ["wallet", "صافي الشهر", "رواتب ونسب وسلف وخصومات، وإيجار ومصاريف. ويطلع لك كم بقى."],
      ["stock", "مخزون ينقص لحاله", "حدد مكونات كل منتج، وكل بيعة تنقصها من مخزون فرعها. وننبهك قبل ما يخلص الصنف."],
      ["home", "أكثر من فرع", "السعر يختلف من فرع لفرع إذا تبغى. الموظف يشوف فرعه، وأنت تشوف الكل."],
    ],
  },
  {
    title: "تطمّن وعميلك يرجع",
    items: [
      ["badge", "صلاحيات لكل موظف", "كاشير أو مشرف أو باريستا أو محاسب، وأنت تحدد وش يشوف كل واحد."],
      ["eye", "ما ينحذف شي", "العملية الغلط تنلغي بسبب مكتوب، ويبقى اسم من ألغاها ووقته."],
      ["people", "نظام ولاء", "أختام بعدد الزيارات أو نقاط حسب المبلغ. وبطاقة العميل على جواله بدون تطبيق."],
      ["help", "دعم من داخل النظام", "دليل استخدام تبحث فيه، وتذكرة تتابع ردها من نفس الشاشة."],
    ],
  },
];

const STEPS = [
  ["سجّل محلك", "اسم المحل ونشاطه، وحسابك يجهز مباشرة."],
  ["أضف منتجاتك وأسعارها", "وحسابات موظفيك إذا عندك أحد."],
  ["ابدأ البيع", "من جوالك أو الآيباد أو الكمبيوتر."],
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
  // المسجّل يشوف التعريف أيضاً، وزره يفتح لوحته بدل التسجيل. التطبيق من الأيقونة يفتح /home مباشرة
  const inside = await isSignedIn();
  const start = inside
    ? { href: "/home", name: "افتح لوحتك" }
    : { href: code ? `/signup?ref=${code}` : "/signup", name: "ابدأ تجربتك المجانية" }; // ref: جاء من رابط مسوّق
  const contact = whatsappLink("السلام عليكم، عندي سؤال عن كاشير جازة", SUPPORT_WHATSAPP);
  return (
    <>
      <header className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4">
        <Logo />
        <p className="flex-1 text-lg font-bold">كاشير جازة</p>
        <Link href={inside ? "/home" : "/login"} className="grid min-h-11 place-items-center rounded-xl px-3 font-medium text-action">
          {inside ? "لوحتك" : "تسجيل الدخول"}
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
            <Link href={start.href} className={`mt-6 sm:inline-grid ${primary}`}>
              {start.name}
            </Link>
            {!inside && <p className="mt-3 text-muted">14 يوماً مجاناً، وبدون بطاقة بنكية.</p>}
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
            <div className="mt-6 grid gap-10 md:grid-cols-3 md:gap-8">
              {FEATURES.map(({ title, items }) => (
                <div key={title}>
                  <h3 className="font-bold text-action">{title}</h3>
                  <ul className="mt-4 grid gap-6">
                    {items.map(([icon, name, text]) => (
                      <li key={name} className="flex gap-3">
                        <Icon name={icon} className="mt-0.5 size-6 shrink-0 text-action" />
                        <div>
                          <h4 className="font-bold">{name}</h4>
                          <p className="mt-1 leading-7 text-muted">{text}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="pager" className="bg-green-800 text-white">
          <div className="mx-auto grid max-w-5xl items-center gap-6 px-4 py-12 md:grid-cols-2">
            <div className="md:order-last">
              <PagerDisc number={35} state="ringing" />
            </div>
            <div>
              <h2 id="pager" className="text-3xl leading-snug font-bold text-balance">
                جوال العميل هو البيجر
              </h2>
              <p className="mt-3 max-w-md text-lg leading-8">
                يصوّر رمزاً بعد الطلب، ولما تضغط «جاهز» ينبّهه جواله. ما تشتري أجهزة، وما يحمّل العميل تطبيقاً.
              </p>
              <p className="mt-3 max-w-md leading-7">أندرويد يهتز ويوصله إشعار. وفي الآيفون يرن والصفحة مفتوحة.</p>
            </div>
          </div>
        </section>

        <section aria-labelledby="attendance" className="mx-auto grid max-w-5xl items-center gap-8 px-4 py-12 md:grid-cols-2">
          <Image src={attend} alt="شاشة الموظف: زر طالع مؤقتاً وزر سجّل انصرافي، ببيانات تجريبية" unoptimized className="order-last mx-auto h-auto w-64 rounded-2xl border border-line md:order-first" />
          <div>
            <h2 id="attendance" className="text-3xl leading-snug font-bold text-balance">
              حضور موظفيك من جوالاتهم
            </h2>
            <p className="mt-3 max-w-md text-lg leading-8 text-muted">
              الموظف يسجّل حضوره بضغطة، وما تنقبل إلا داخل نطاق الفرع اللي تحدده من قوقل ماب.
            </p>
            <p className="mt-3 max-w-md text-lg leading-8 text-muted">يطلع لك التأخير والغياب وساعات كل شهر، ومتى طلع خلال الدوام ومتى رجع.</p>
          </div>
        </section>

        <section id="plans" aria-labelledby="plans-title" className="border-t border-line">
          <div className="mx-auto max-w-5xl px-4 py-12">
            <h2 id="plans-title" className="text-2xl font-bold">
              الباقات والأسعار
            </h2>
            <p className="mt-2 max-w-xl leading-7 text-muted">
              السعر شهري لكل فرع، وإذا دفعت سنة تاخذ شهرين مجاناً. والتجربة 14 يوماً فيها كل المميزات.
            </p>
            <ul className="mt-6 grid gap-4 md:grid-cols-3">
              {(Object.keys(PLANS) as Plan[]).map((id) => {
                const { name, price, about, features } = PLANS[id];
                return (
                  <li key={id} className="flex flex-col rounded-2xl border border-line bg-white p-5">
                    <h3 className="text-lg font-bold">{name}</h3>
                    <p className="mt-1 leading-7 text-muted md:min-h-14">{about}</p>
                    <p className="mt-3">
                      <strong className="text-4xl">{price / 100}</strong> ريال شهرياً للفرع
                    </p>
                    <p className="mt-1 text-sm text-muted">أو {formatPrice(planPrice(id, 1, 12))} للسنة</p>
                    <ul className="mt-4 mb-5 grid gap-2">
                      {features.map((f) => (
                        <li key={f} className="flex gap-2 leading-7">
                          <Icon name="check" className="mt-1 size-5 shrink-0 text-action" />
                          {f}
                        </li>
                      ))}
                    </ul>
                    <a
                      href={whatsappLink(`السلام عليكم، أبغى أشترك في باقة ${name} من كاشير جازة`, SUPPORT_WHATSAPP)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`اشترك بالواتساب في باقة ${name}`}
                      className="mt-auto grid min-h-12 place-items-center rounded-xl border border-action px-4 font-bold text-action"
                    >
                      اشترك بالواتساب
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section aria-labelledby="steps" className="border-y border-line bg-white">
          <div className="mx-auto max-w-5xl px-4 py-12">
            <h2 id="steps" className="text-2xl font-bold">
              كيف تبدأ؟
            </h2>
            <ol className="mt-6 grid gap-6 md:grid-cols-3">
              {STEPS.map(([title, text], i) => (
                <li key={title} className="flex gap-3">
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-action font-bold text-white">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="font-bold">{title}</h3>
                    <p className="mt-1 leading-7 text-muted">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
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
            <Link href={start.href} className={primary}>
              {start.name}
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
