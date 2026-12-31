import type { Metadata } from "next";
import Link from "next/link";
import { formatDay } from "@/lib/day";
import { formatPrice } from "@/lib/money";
import { canReadSheets } from "@/lib/read-sheet";
import { sheetChecks, sheetLines } from "@/lib/sheet";
import { formatTime } from "@/lib/sales";
import { whatsappReady } from "@/lib/whatsapp-api";
import { getPhotos, type Item } from "./data";
import { PhoneForm } from "./phone";

export const metadata: Metadata = { title: "مبيعات الواتساب" };

/** [الكلام، يحتاج المالك] */
function status(p: Item): [string, boolean] {
  if (p.state === "reading") return ["نقرأها الآن", false];
  if (p.state === "duplicate") return ["مكررة، ما انضافت", false];
  if (p.state === "dismissed") return ["ما انحسبت", false];
  if (p.reviewed) return ["راجعتها", false];
  if (p.state === "review") return ["تختلف عن المسجّل، وما انضافت", true];
  if (p.state === "failed") return ["ما انقرت، سجّلها بنفسك", true];
  return p.read && sheetChecks(p.read, sheetLines(p.read)).some(([ok]) => !ok) ? ["انضافت، وفيها فرق", true] : ["انضافت، راجعها", true];
}

export default async function WhatsappSheets() {
  const { me, db, data } = await getPhotos();
  if (!data) return <p className="rounded-2xl border border-line bg-white p-4 leading-7">مبيعات الواتساب تشتغل بعد تشغيل ملفها في قاعدة البيانات.</p>;
  const barbers = await db.from("barbers").select("id, name, branch:branches(name)").eq("active", true).neq("sells", false).order("name").overrideTypes<{ id: string; name: string; branch: { name: string } }[], { merge: false }>();
  if (barbers.error) throw new Error(`تعذر قراءة الموظفين: ${barbers.error.message}`);
  const waiting = data.photos.filter((p) => status(p)[1]).length;
  return (
    <div className="mx-auto grid max-w-md gap-4">
      <h1 className="text-xl font-bold">مبيعات الواتساب</h1>
      {!(whatsappReady() && canReadSheets()) && (
        <p className="rounded-xl bg-amber-100 p-3 leading-7">
          الاستقبال ما اشتغل للحين. ناقص في إعدادات الموقع: {[!whatsappReady() && "مفاتيح واتساب", !canReadSheets() && "مفتاح Claude"].filter(Boolean).join(" و")}.
        </p>
      )}
      <section aria-labelledby="photos" className="rounded-2xl border border-line bg-white p-4">
        <h2 id="photos" className="font-bold">
          الأوراق المرسلة{waiting > 0 && `، تنتظر مراجعتك: ${waiting}`}
        </h2>
        {!data.photos.length && <p className="mt-2 leading-7 text-muted">ما وصل شيء. اربط أرقام الموظفين تحت، ثم خلّهم يرسلون صورة الورقة لرقم جازة في الواتساب.</p>}
        <ul className="divide-y divide-line">
          {data.photos.map((p) => {
            const [text, needs] = status(p);
            return (
              <li key={p.id}>
                <Link href={`/sell/sheet/whatsapp/${p.id}`} className="block py-3">
                  <span className="flex justify-between gap-3 font-bold">
                    <span className="min-w-0 break-words">
                      {p.barber}، {p.branch}
                    </span>
                    {p.total > 0 && <span className="shrink-0">{formatPrice(p.total)}</span>}
                  </span>
                  <span className="block text-sm text-muted">
                    مبيعات {formatDay(p.day)}. وصلت {formatTime(p.at, me.org.timezone)}
                  </span>
                  <span className={`mt-1 inline-block rounded-lg px-2 py-0.5 text-sm font-medium ${needs ? "bg-amber-100" : "bg-page"}`}>{text}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-labelledby="phones" className="rounded-2xl border border-line bg-white p-4">
        <h2 id="phones" className="font-bold">
          أرقام الموظفين
        </h2>
        <p className="mt-1 text-sm leading-6 text-muted">الرقم اللي يرسل منه الموظف في الواتساب. كل ورقة تنضاف باسم صاحب الرقم.</p>
        {barbers.data.map((b) => (
          <PhoneForm key={b.id} id={b.id} name={`${b.name}، ${b.branch.name}`} phone={data.phones.find((p) => p.barber_id === b.id)?.phone ?? ""} />
        ))}
      </section>
      <Link href="/sell/sheet" className="grid min-h-11 place-items-center font-medium text-action">
        رجوع لمبيعات اليوم
      </Link>
    </div>
  );
}
