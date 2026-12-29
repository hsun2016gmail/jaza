"use client";

import { useState } from "react";
import { ShopLogo } from "../../../shop-logo";

const MAX = 190_000; // حد قاعدة البيانات 200 ألف حرف

/** يصغّر الصورة في الجوال نفسه: أسرع في الرفع، ويشيل موقع التصوير وبياناته. */
async function shrink(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const draw = canvas.getContext("2d")!;
    draw.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = canvas.toDataURL("image/png"); // يحافظ على الخلفية الشفافة
    if (png.length <= MAX) return png;
    draw.globalCompositeOperation = "destination-over";
    draw.fillStyle = "#fff";
    draw.fillRect(0, 0, canvas.width, canvas.height);
    const jpeg = canvas.toDataURL("image/jpeg", 0.85);
    return jpeg.length <= MAX ? jpeg : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function LogoInput({ current }: { current: string | null }) {
  const [value, setValue] = useState(""); // فاضي = بدون تغيير، أو remove، أو الصورة الجديدة
  const [error, setError] = useState("");
  const box = "size-24 shrink-0 rounded-2xl border border-line bg-white object-contain p-1";
  return (
    <div>
      <p className="font-medium">شعار المحل</p>
      <input type="hidden" name="logo" value={value} />
      <div className="mt-1 flex items-center gap-3">
        {value.startsWith("data:") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="الشعار الجديد" className={box} />
        ) : current && value !== "remove" ? (
          <ShopLogo id={current} className={box} />
        ) : (
          <span className={`grid place-items-center text-sm text-muted ${box}`}>بدون شعار</span>
        )}
        <div className="grid gap-1">
          <label className="grid min-h-11 cursor-pointer place-items-center rounded-xl border border-line bg-white px-4 font-medium text-action has-[:focus-visible]:outline-2">
            اختر صورة الشعار
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                const image = await shrink(file);
                setError(image ? "" : "ما قدرنا نقرأ هذه الصورة. جرّب صورة PNG أو JPG");
                if (image) setValue(image);
              }}
            />
          </label>
          {(value.startsWith("data:") || (current && value !== "remove")) && (
            <button type="button" onClick={() => setValue(current ? "remove" : "")} className="min-h-11 text-sm text-muted underline">
              شيل الشعار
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
