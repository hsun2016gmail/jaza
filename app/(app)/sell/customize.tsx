import { useEffect, useRef, useState } from "react";
import { formatPrice } from "@/lib/money";
import { priceLine, type Line, type Priced } from "@/lib/options";

const chip =
  "grid min-h-12 cursor-pointer place-items-center rounded-xl border border-line px-3 py-1 text-center font-medium break-words has-checked:border-action has-checked:bg-action has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#0b5cff]";

/** اختيار النوع والإضافات قبل دخول المنتج في الطلب. */
export function Customize({
  product,
  onAdd,
  onClose,
}: {
  product: Priced;
  onAdd: (line: Omit<Line, "qty">) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const [size, setSize] = useState(product.sizes[0]?.name ?? "");
  const [extras, setExtras] = useState<string[]>([]);
  // بترتيب المنتج، فنفس الاختيار يصير سطراً واحداً
  const line = { id: product.id, size, extras: product.extras.map((e) => e.name).filter((n) => extras.includes(n)) };
  const priced = priceLine({ ...line, qty: 1 }, [product]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="customize-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-white text-ink backdrop:bg-black/50 sm:m-auto sm:max-w-md sm:rounded-3xl"
    >
      <div className="flex flex-col gap-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3">
          <h2 id="customize-title" className="text-xl font-bold break-words">
            {product.name}
          </h2>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="min-h-11 px-2 font-medium text-action"
          >
            إغلاق
          </button>
        </div>
        {product.sizes.length > 0 && (
          <fieldset>
            <legend className="text-sm text-muted">النوع</legend>
            <div className="mt-1 grid grid-cols-3 gap-2">
              {product.sizes.map((s) => (
                <label key={s.name} className={chip}>
                  <input
                    type="radio"
                    name={`size-${product.id}`}
                    checked={s.name === size}
                    onChange={() => setSize(s.name)}
                    className="sr-only"
                  />
                  {s.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {product.extras.length > 0 && (
          <fieldset>
            <legend className="text-sm text-muted">إضافات</legend>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {product.extras.map((e) => (
                <label key={e.name} className={chip}>
                  <input
                    type="checkbox"
                    checked={extras.includes(e.name)}
                    onChange={(x) =>
                      setExtras(x.target.checked ? [...extras, e.name] : extras.filter((n) => n !== e.name))
                    }
                    className="sr-only"
                  />
                  <span>
                    {e.name}
                    {e.price > 0 && <span className="block text-sm">+{formatPrice(e.price)}</span>}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <button
          type="button"
          disabled={!priced}
          onClick={() => onAdd(line)}
          className="min-h-12 rounded-xl bg-action font-bold text-white disabled:opacity-60"
        >
          أضف للطلب{priced && `، ${formatPrice(priced.price)}`}
        </button>
      </div>
    </dialog>
  );
}
