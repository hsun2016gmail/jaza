"use client";

import { useState } from "react";

const MAX = 190_000; // حد قاعدة البيانات 200 ألف حرف

/** يصغّر الصورة في الجوال نفسه: أسرع في الرفع، ويشيل موقع التصوير وبياناته. */
export async function shrink(file: File, size: number, photo: boolean, max = MAX): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const draw = canvas.getContext("2d")!;
    draw.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (!photo) {
      const png = canvas.toDataURL("image/png"); // يحافظ على خلفية الشعار الشفافة
      if (png.length <= MAX) return png;
    }
    draw.globalCompositeOperation = "destination-over";
    draw.fillStyle = "#fff";
    draw.fillRect(0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.6, 0.4]) {
      const jpeg = canvas.toDataURL("image/jpeg", quality);
      if (jpeg.length <= max) return jpeg;
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** حقل صورة: name فاضي = بدون تغيير، أو remove، أو الصورة نفسها. */
export function ImageInput({ name, what, current, photo = false, screenshot = false }: {
  name: string;
  /** «الشعار» أو «الصورة» */
  what: string;
  /** رابط الصورة الحالية */
  current: string | null;
  /** صورة منتج: أكبر، وتنقص للمربع. غيرها شعار */
  photo?: boolean;
  /** صورة شاشة للدعم: كبيرة عشان الكتابة تنقرأ */
  screenshot?: boolean;
}) {
  const [value, setValue] = useState(""); // فاضي = بدون تغيير، أو remove، أو الصورة الجديدة
  const [error, setError] = useState("");
  const picture = photo || screenshot;
  const box = `size-24 shrink-0 rounded-2xl border border-line bg-white ${photo ? "object-cover" : "object-contain p-1"}`;
  return (
    <div>
      <p className="font-medium">{screenshot ? "أرفق صورة (اختياري)" : photo ? "الصورة (اختياري)" : "شعار المحل"}</p>
      <input type="hidden" name={name} value={value} />
      <div className="mt-1 flex items-center gap-3">
        {value.startsWith("data:") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt={`${what} ${picture ? "الجديدة" : "الجديد"}`} className={box} />
        ) : current && value !== "remove" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current} alt="" className={box} />
        ) : (
          <span className={`grid place-items-center text-sm text-muted ${box}`}>{picture ? "بدون صورة" : "بدون شعار"}</span>
        )}
        <div className="grid gap-1">
          <label className="grid min-h-11 cursor-pointer place-items-center rounded-xl border border-line bg-white px-4 font-medium text-action has-[:focus-visible]:outline-2">
            {picture ? "اختر صورة أو صوّر" : "اختر صورة الشعار"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                const image = await (screenshot ? shrink(file, 1280, true, 390_000) : shrink(file, photo ? 480 : 320, photo));
                setError(image ? "" : "ما قدرنا نقرأ هذه الصورة. جرّب صورة PNG أو JPG");
                if (image) setValue(image);
              }}
            />
          </label>
          {(value.startsWith("data:") || (current && value !== "remove")) && (
            <button type="button" onClick={() => setValue(current ? "remove" : "")} className="min-h-11 text-sm text-muted underline">
              شيل {what}
            </button>
          )}
        </div>
      </div>
      <p role="alert" className="mt-1 font-medium text-red-700 empty:hidden">
        {error}
      </p>
    </div>
  );
}
