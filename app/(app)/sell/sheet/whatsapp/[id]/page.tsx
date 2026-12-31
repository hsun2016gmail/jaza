import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { addDays, businessDay } from "@/lib/day";
import { UUID } from "@/lib/shop";
import { sheetLines, type SheetLine } from "@/lib/sheet";
import { ReviewForm } from "../../form";
import { approve, dismiss } from "../actions";
import { getPhotos } from "../data";

export const metadata: Metadata = { title: "مراجعة ورقة" };

export default async function ReviewPhoto({ params }: PageProps<"/sell/sheet/whatsapp/[id]">) {
  const [{ id }, { me, db, data }] = await Promise.all([params, getPhotos()]);
  const item = data?.photos.find((p) => p.id === id);
  if (!item || !UUID.test(id)) notFound();
  if (item.state === "reading") return <p className="rounded-2xl border border-line bg-white p-4">نقرأ الورقة الآن. حدّث الصفحة بعد شوي.</p>;
  const { data: detail, error } = await db.rpc("sheet_photo", { p_id: id });
  if (error || !detail) throw new Error(`تعذر قراءة الورقة: ${error?.message}`);
  const d = detail as { photo: string | null; mime: string | null; lines: SheetLine[] | null; others: number; live: number };
  const today = businessDay(new Date(), me.org.timezone, me.org.day_start_hour);
  return (
    <div className="mx-auto max-w-md">
      <ReviewForm
        title={`ورقة ${item.barber}، ${item.branch}`}
        action={approve.bind(null, id)}
        image={d.photo && `data:${d.mime};base64,${d.photo}`}
        read={item.read}
        lines={d.lines ?? (item.read ? sheetLines(item.read) : [])}
        day={item.day}
        days={{ min: addDays(today, -31), max: today }}
        others={d.others}
        live={d.live}
      />
      {item.state !== "dismissed" && (
        <form action={dismiss.bind(null, id, item.day)} className="mt-4 grid">
          <button className="min-h-11 font-medium text-red-700">لا تحسب هذه الورقة</button>
        </form>
      )}
    </div>
  );
}
