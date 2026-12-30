import Link from "next/link";
import { useId } from "react";

const control =
  "mt-1 block min-h-12 w-full rounded-xl border border-line bg-white px-3 text-base font-normal";

export function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & React.ComponentProps<"input">) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <input autoComplete="off" {...input} id={id} aria-describedby={hint && `${id}-hint`} className={control} />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function TextArea({ label, hint, ...area }: { label: string; hint?: string } & React.ComponentProps<"textarea">) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <textarea rows={4} {...area} id={id} aria-describedby={hint && `${id}-hint`} className={`${control} py-2 leading-7`} />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Select({
  label,
  hint,
  options,
  ...select
}: { label: string; hint?: string; options: (readonly [string, string])[] } & React.ComponentProps<"select">) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <select {...select} id={id} aria-describedby={hint && `${id}-hint`} className={control}>
        {options.map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export type Branch = {
  id: string;
  name: string;
  active: boolean;
  /** غير موجودة لين يتشغّل ملف المراجعة في قاعدة البيانات */
  menu_id?: string;
  camera_name?: string;
  camera_offset_minutes?: number;
  /** ناقصة لين يتشغّل ملف الحضور، و null إذا ما تحدد الموقع */
  lat?: number | null;
  lng?: number | null;
  geo_radius?: number;
};

export function BranchSelect({ branches, value }: { branches: Branch[]; value?: string }) {
  // الفرع الموقوف يظهر فقط إذا كان هو المختار حالياً
  const options = branches.filter((b) => b.active || b.id === value);
  const id = useId();
  if (options.length === 0) {
    return (
      <p className="leading-7">
        ما فيه فرع مفعّل.{" "}
        <Link href="/manage/branches/new" className="font-medium text-action underline">
          أضف فرعاً أولاً
        </Link>
      </p>
    );
  }
  return (
    <div>
      <label htmlFor={id} className="font-medium">
        الفرع
      </label>
      <select id={id} name="branch" defaultValue={value ?? ""} className={control}>
        <option value="" disabled>
          اختر الفرع
        </option>
        {options.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
            {!b.active && " (موقوف)"}
          </option>
        ))}
      </select>
    </div>
  );
}

/** عامل ما يقدّم خدمات، مثل النظافة: له راتب وما يظهر في البيع. */
export function SellsBox({ sells }: { sells: boolean }) {
  return (
    <label className="flex min-h-11 items-start gap-3 font-medium">
      <input type="checkbox" name="sells" defaultChecked={sells} className="mt-1 size-5 accent-action" />
      <span>
        يظهر في شاشة البيع
        <span className="block text-sm font-normal text-muted">شيل العلامة لعامل ما يقدّم خدمات، مثل النظافة.</span>
      </span>
    </label>
  );
}

export function ActiveBox({ active, hint }: { active: boolean; hint: string }) {
  return (
    <label className="flex min-h-11 items-start gap-3 font-medium">
      <input type="checkbox" name="active" defaultChecked={active} className="mt-1 size-5 accent-action" />
      <span>
        مفعّل
        <span className="block text-sm font-normal text-muted">{hint}</span>
      </span>
    </label>
  );
}
