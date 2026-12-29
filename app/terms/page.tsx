import type { Metadata } from "next";
import Link from "next/link";
import { SUPPORT_WHATSAPP } from "@/lib/contact";
import { whatsappLink } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "الشروط والخصوصية" };

const SECTIONS: [string, string[]][] = [
  [
    "الخدمة",
    [
      "كاشير جازة نظام لتسجيل مبيعات محلات الخدمات، مثل الحلاقة والكوفيهات والمغاسل والصيانة، وعرض تقاريرها. يحتاج إنترنت ليعمل.",
      "الإيصال الصادر منه ليس فاتورة ضريبية، والنظام غير مربوط بهيئة الزكاة والضريبة والجمارك. التزامك بالفوترة الإلكترونية، إن وجد، يبقى عليك.",
    ],
  ],
  [
    "التجربة المجانية",
    [
      "مدتها 14 يوماً ولا تحتاج بطاقة بنكية. بعدها يتوقف تسجيل البيع ما لم تشترك، وتبقى إيصالاتك وتقاريرك متاحة لك.",
      "النظام في مرحلة تجريبية. راجع أرقامك، واحتفظ بنسخة من تقاريرك المهمة.",
      "يحق لنا إيقاف أي حساب يُستخدم في مخالفة أو إساءة استخدام.",
    ],
  ],
  [
    "البيانات اللي نحفظها",
    [
      "اسم الصالون، واسمك وجوالك وبريدك، وأسماء الكاشيرات وبريدهم، وأسماء العمال ورواتبهم.",
      "عمليات البيع: الخدمات والأسعار وطريقة الدفع والوقت، والعمليات الملغاة وأسبابها.",
      "رقم جوال العميل اللي تكتبه لإرسال الإيصال بالواتساب ما نحفظه.",
      "وقت التسجيل نحفظ بصمة مشفرة لعنوان جهازك لمنع التسجيل الآلي، وتنحذف تلقائياً بعد يوم تقريباً مع التسجيلات اللاحقة.",
    ],
  ],
  [
    "من يشوف بياناتك",
    [
      "كل صالون معزول عن غيره. الكاشير يشوف فرعه، والمالك يشوف كل فروعه.",
      "إدارة كاشير جازة تشوف بيانات اشتراكك للتواصل معك. شاشات الإدارة ما تعرض مبيعاتك، وقد نصل لها تقنياً عند الحاجة لحل مشكلة أو حماية النظام.",
      "البيانات محفوظة لدى مزودي الاستضافة Supabase وNetlify، وقد تكون خوادمهم خارج المملكة. ما نبيع بياناتك لأحد.",
    ],
  ],
  ["حذف بياناتك", ["تقدر تطلب نسخة من بياناتك أو حذف حسابك بالتواصل معنا بالواتساب."]],
];

export default function Terms() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <Link href="/" className="inline-grid min-h-11 place-items-center font-medium text-action">
        كاشير جازة
      </Link>
      <h1 className="mt-2 text-3xl font-bold">الشروط والخصوصية</h1>
      <p className="mt-2 text-muted">آخر تحديث: 28 ديسمبر 2026</p>
      {SECTIONS.map(([title, lines]) => (
        <section key={title} className="mt-8">
          <h2 className="text-xl font-bold">{title}</h2>
          {lines.map((line) => (
            <p key={line} className="mt-2 leading-8">
              {line}
            </p>
          ))}
        </section>
      ))}
      <a
        href={whatsappLink("السلام عليكم، عندي سؤال عن الخصوصية في كاشير جازة", SUPPORT_WHATSAPP)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-8 inline-grid min-h-12 place-items-center rounded-xl border border-line bg-white px-6 font-medium text-action"
      >
        تواصل معنا بالواتساب
      </a>
    </main>
  );
}
