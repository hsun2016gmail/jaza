import { OptionFields } from "./options";
import { Field, type Branch } from "../_ui/fields";
import { ImageInput } from "../_ui/image-input";
import type { Words } from "@/lib/activity";
import type { Service } from "../data";

const plain = (halalas?: number) => (halalas === undefined ? "" : String(halalas / 100));

export function ServiceFields({
  branches,
  service,
  words,
  others,
  photos,
  describe,
}: {
  branches: Branch[];
  service?: Service;
  words: Words;
  /** بقية القائمة، للتصنيفات والنسخ. ناقصة إذا ما تشغّل ملف الإضافات */
  others?: Service[];
  /** الصور جاهزة في قاعدة البيانات */
  photos: boolean;
  /** الوصف جاهز في قاعدة البيانات */
  describe: boolean;
}) {
  return (
    <>
      <Field label={`اسم ${words.theItem}`} name="name" defaultValue={service?.name} />
      <Field label="السعر الأساسي بالريال" name="price" inputMode="decimal" defaultValue={plain(service?.price)} />
      {photos && <ImageInput photo name="photo" what="الصورة" current={service?.photo_id ? `/photo/${service.photo_id}` : null} />}
      {describe && <Field label="الوصف (اختياري)" name="description" maxLength={200} defaultValue={service?.description} hint="يظهر للعميل في المنيو." />}
      {others && (
        <OptionFields
          eg={words.eg}
          category={service?.category}
          sizes={service?.sizes}
          extras={service?.extras}
          others={others.filter((o) => o.id !== service?.id).map(({ id, name, category = "", sizes = [], extras = [] }) => ({ id, name, category, sizes, extras }))}
        />
      )}
      <fieldset className="flex flex-col gap-3 rounded-xl border border-line p-3">
        <legend className="px-1 font-medium">سعر مختلف لفرع معيّن</legend>
        <p className="text-sm text-muted">اترك الحقل فارغاً ليأخذ الفرع السعر الأساسي.</p>
        {branches
          .filter((b) => b.active)
          .map((b) => (
            <Field
              key={b.id}
              label={b.name}
              name={`price-${b.id}`}
              inputMode="decimal"
              defaultValue={plain(service?.prices.find((p) => p.branch_id === b.id)?.price)}
            />
          ))}
      </fieldset>
    </>
  );
}
