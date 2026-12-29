import { OptionFields } from "./options";
import { Field, type Branch } from "../_ui/fields";
import type { Service } from "../data";

const plain = (halalas?: number) => (halalas === undefined ? "" : String(halalas / 100));

export function ServiceFields({
  branches,
  service,
  label,
  others,
}: {
  branches: Branch[];
  service?: Service;
  label: string;
  /** بقية القائمة، للتصنيفات والنسخ. ناقصة إذا ما تشغّل ملف الإضافات */
  others?: Service[];
}) {
  return (
    <>
      <Field label={`اسم ${label}`} name="name" defaultValue={service?.name} />
      <Field label="السعر الأساسي بالريال" name="price" inputMode="decimal" defaultValue={plain(service?.price)} />
      {others && (
        <OptionFields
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
