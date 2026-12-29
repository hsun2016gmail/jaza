import type { Metadata } from "next";
import { wordsOf } from "@/lib/activity";
import { formatPrice } from "@/lib/money";
import type { Priced } from "@/lib/options";
import { UUID, type Shop } from "@/lib/shop";
import { createClient } from "@/lib/supabase";
import { Photo } from "../../photo";
import { ShopLogo } from "../../shop-logo";

export const metadata: Metadata = { title: "المنيو", referrer: "no-referrer" };

type MenuItem = Priced & { description: string };
type Menu = Shop & { name: string; branch: string; activity: string; items: MenuItem[] };

/** منيو الفرع للعميل، بدون دخول. */
export default async function MenuPage({ params }: PageProps<"/m/[id]">) {
  const { id } = await params;
  const { data, error } = UUID.test(id) ? await (await createClient()).rpc("public_menu", { p_id: id }) : { data: null, error: null };
  if (error) throw new Error(`تعذر قراءة المنيو: ${error.message}`);
  if (!data) {
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <h1 className="text-xl font-bold">المنيو غير متاح حالياً</h1>
      </main>
    );
  }
  const menu = data as Menu;
  // التصنيفات بترتيبها، واللي بدون تصنيف في الأخير
  const categories = [...new Set(menu.items.map((i) => i.category))].sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b, "ar"));
  const phones = [menu.contact_phone, menu.contact_phone2].filter((p) => p);
  return (
    <div className="mx-auto max-w-5xl pb-10">
      <header className="flex items-center gap-4 bg-ink p-5 text-white sm:rounded-b-3xl">
        {menu.logo_id && <ShopLogo id={menu.logo_id} className="size-16 shrink-0 rounded-2xl bg-white p-1" />}
        <div className="min-w-0">
          <h1 className="text-2xl font-bold break-words">{menu.name}</h1>
          <p className="break-words text-[#d8c9bf]">{menu.branch}</p>
        </div>
      </header>
      {categories.length > 1 && (
        <nav aria-label="التصنيفات" className="sticky top-0 z-10 flex gap-2 overflow-x-auto bg-page px-4 py-3">
          {categories.map((c, i) => (
            <a key={c} href={`#c${i}`} className="grid min-h-11 shrink-0 place-items-center rounded-xl border border-line bg-white px-4 font-medium text-action">
              {c || "أخرى"}
            </a>
          ))}
        </nav>
      )}
      <main className="px-4">
        {menu.items.length === 0 && <p className="mt-6 text-center text-muted">ما فيه {wordsOf(menu).items} معروضة الآن.</p>}
        {categories.map((c, i) => (
          <section key={c} id={`c${i}`} aria-labelledby={`t${i}`} className="scroll-mt-20 pt-5">
            <h2 id={`t${i}`} className={categories.length > 1 ? "text-xl font-bold" : "sr-only"}>
              {c || "أخرى"}
            </h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {menu.items.filter((x) => x.category === c).map((x) => (
                <Item key={x.id} item={x} />
              ))}
            </ul>
          </section>
        ))}
      </main>
      {(menu.address || phones.length > 0) && (
        <footer className="mt-8 px-4 text-center text-muted">
          {menu.address && <p className="break-words">{menu.address}</p>}
          {phones.map((p) => (
            <a key={p} href={`tel:${p}`} className="mx-2 inline-grid min-h-11 place-items-center font-medium text-action">
              <bdi dir="ltr">{p}</bdi>
            </a>
          ))}
        </footer>
      )}
    </div>
  );
}

function Item({ item }: { item: MenuItem }) {
  // النوع يعرض سعره كامل، والإضافة تعرض زيادتها
  return (
    <li className="flex gap-3 rounded-2xl border border-line bg-white p-3">
      {item.photo && <Photo id={item.photo} className="size-24 shrink-0 rounded-xl" />}
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-3 font-bold">
          <h3 className="min-w-0 break-words">{item.name}</h3>
          {item.sizes.length === 0 && <p className="shrink-0">{formatPrice(item.price)}</p>}
        </div>
        {item.description && <p className="mt-1 text-sm leading-6 break-words text-muted">{item.description}</p>}
        {item.sizes.length > 0 && (
          <ul className="mt-1">
            {item.sizes.map((s) => (
              <li key={s.name} className="flex justify-between gap-3 py-0.5">
                <span className="min-w-0 break-words">{s.name}</span>
                <span className="shrink-0 font-bold">{formatPrice(item.price + s.price)}</span>
              </li>
            ))}
          </ul>
        )}
        {item.extras.length > 0 && (
          <p className="mt-1 text-sm leading-6 break-words text-muted">
            إضافات: {item.extras.map((e) => (e.price ? `${e.name} +${formatPrice(e.price)}` : e.name)).join("، ")}
          </p>
        )}
      </div>
    </li>
  );
}
