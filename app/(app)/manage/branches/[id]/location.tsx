"use client";

import { useState } from "react";
import { locate } from "@/lib/locate";
import { mapFrame, mapLink, parsePlace, type Place } from "@/lib/place";
import { Field, Select } from "../../_ui/fields";
import { lookupPlace } from "../actions";

const NOT_FOUND = "ما لقينا الموقع في هذا الرابط. في قوقل ماب اضغط مطوّلاً على مكان الفرع لين يطلع دبوس، وانسخ الرقمين والصقهما هنا.";

/** موقع الفرع: رابط من قوقل ماب، أو موقع الجوال الآن. الخريطة للتأكد قبل الحفظ. */
export function LocationField({ value, radius }: { value: Place | null; radius: number }) {
  const [place, setPlace] = useState(value);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  function found(p: Place | null, problem = NOT_FOUND) {
    setBusy("");
    setError(p ? "" : problem);
    if (p) {
      setPlace(p);
      setText("");
    }
  }
  async function search(value: string) {
    const direct = parsePlace(value);
    if (direct) return found(direct);
    setBusy("نقرأ الرابط…");
    try {
      found(await lookupPlace(value));
    } catch {
      found(null, "ما قدرنا نفتح الرابط. تأكد من الإنترنت وجرّب مرة ثانية.");
    }
  }
  async function here() {
    setError("");
    setBusy("نحدد موقعك…");
    try {
      const at = await locate(20, 10_000);
      if (at.accuracy > 100) return found(null, "موقعك غير دقيق الآن. قف عند باب الفرع وجرّب، أو الصق الرابط من قوقل ماب.");
      found({ lat: Number(at.latitude.toFixed(6)), lng: Number(at.longitude.toFixed(6)) });
    } catch (e) {
      found(null, (e as Error).message);
    }
  }
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-xl border border-line p-3">
      <legend className="px-1 font-medium">موقع الفرع للحضور والانصراف</legend>
      <input type="hidden" name="lat" value={place?.lat ?? ""} />
      <input type="hidden" name="lng" value={place?.lng ?? ""} />
      <Field
        label="رابط الفرع من قوقل ماب"
        name="maps"
        dir="ltr"
        maxLength={2000}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setError("");
        }}
        onPaste={(e) => {
          e.preventDefault();
          const pasted = e.clipboardData.getData("text");
          setText(pasted);
          void search(pasted);
        }}
        hint="افتح الفرع في قوقل ماب، ثم مشاركة، ثم انسخ الرابط والصقه هنا."
      />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!!busy || !text.trim()} onClick={() => search(text)} className="min-h-12 rounded-xl border border-line px-2 font-medium text-action disabled:opacity-50">
          اعرضه على الخريطة
        </button>
        <button type="button" disabled={!!busy} onClick={here} className="min-h-12 rounded-xl border border-line px-2 font-medium text-action disabled:opacity-50">
          أنا في الفرع الآن
        </button>
      </div>
      <p role="status" className="font-medium empty:hidden">
        {busy}
      </p>
      <p role="alert" className="font-medium leading-7 text-red-700 empty:hidden">
        {error}
      </p>
      {place && (
        <>
          <iframe title="موقع الفرع على الخريطة" src={mapFrame(place)} loading="lazy" referrerPolicy="no-referrer" className="h-56 w-full rounded-xl border border-line" />
          <p className="text-sm leading-6 text-muted">تأكد أن الدبوس على باب الفرع، ثم اضغط حفظ.</p>
          <div className="flex flex-wrap gap-x-4">
            <a href={mapLink(place)} target="_blank" rel="noopener noreferrer" className="inline-grid min-h-11 place-items-center font-medium text-action underline">
              افتحه في قوقل ماب
            </a>
            <button type="button" onClick={() => setPlace(null)} className="min-h-11 font-medium text-red-700 underline">
              شيل الموقع
            </button>
          </div>
          <Select
            label="المسافة المسموحة"
            name="radius"
            defaultValue={String(radius)}
            options={[50, 100, 150, 200, 300, 500].map((m) => [String(m), `${m} متر`] as const)}
            hint="داخل المولات خلّها 200 أو أكثر، لأن الموقع أقل دقة."
          />
        </>
      )}
    </fieldset>
  );
}
