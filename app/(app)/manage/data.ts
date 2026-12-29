import "server-only";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import type { Choice } from "@/lib/options";
import type { Permission } from "@/lib/permissions";
import { createClient } from "@/lib/supabase";
import type { Branch } from "./_ui/fields";

function rows<T>({ data, error }: { data: unknown; error: { message: string } | null }): T[] {
  if (error) throw new Error(`تعذر قراءة البيانات: ${error.message}`);
  return data as T[];
}

/** يقرأ جدولاً باسم المالك، فتحدد RLS المنشأة. */
async function read<T>(table: string, columns: string) {
  const db = await createClient();
  const [result] = await Promise.all([
    db.from(table).select(columns).order("active", { ascending: false }).order("name"),
    requireOwner(),
  ]);
  return rows<T>(result);
}

export type Service = {
  id: string;
  name: string;
  price: number;
  active: boolean;
  /** الثلاثة غير موجودة لين يتشغّل ملف الإضافات */
  category?: string;
  sizes?: Choice[];
  extras?: Choice[];
  /** ناقصة لين يتشغّل ملف المخزون والصور */
  photo_id?: string | null;
  /** ناقص لين يتشغّل ملف المنيو */
  description?: string;
  prices: { branch_id: string; price: number }[];
};
export type Barber = { sells?: boolean; id: string; name: string; active: boolean; branch: { id: string; name: string } };
/** permissions ناقصة لين يتشغّل ملف الصلاحيات */
export type Cashier = Omit<Barber, "sells"> & { permissions?: string[] };

export const getBranches = () => read<Branch>("branches", "*");
export const getServices = () =>
  read<Service>("services", "*, prices:branch_service_prices(branch_id, price)");
/** هل تشغّل ملف الإضافات في قاعدة البيانات؟ */
export async function optionsReady() {
  return !(await (await createClient()).from("services").select("category").limit(1)).error;
}
/** هل تشغّل ملف المخزون؟ صلاحيته ما تنحفظ قبله */
export async function stockReady() {
  return !(await (await createClient()).from("stock_items").select("id").limit(1)).error;
}
/** صلاحيات ما تنحفظ لين يتشغّل ملفها */
export async function missingPermissions(): Promise<Permission[]> {
  const [me, stock] = await Promise.all([requireOwner(), stockReady()]);
  return [...(stock ? [] : ["stock" as const]), ...(me.org.prep_on === undefined ? ["prep" as const] : [])];
}
export const getBarbers = () => read<Barber>("barbers", "*, branch:branches(id, name)");
export async function getCashiers() {
  const db = await createClient();
  const [result] = await Promise.all([
    db
      .from("profiles")
      .select("*, id:user_id, branch:branches(id, name)")
      .eq("role", "cashier")
      .order("active", { ascending: false })
      .order("name"),
    requireOwner(),
  ]);
  return rows<Cashier>(result);
}

export function pick<T extends { id: string }>(list: T[], id: string): T {
  return list.find((x) => x.id === id) ?? notFound();
}
