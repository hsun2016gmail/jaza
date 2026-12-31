import "server-only";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import type { SheetRead } from "@/lib/sheet";
import { createClient } from "@/lib/supabase";

export type Item = {
  id: string;
  barber: string;
  branch: string;
  day: string;
  at: string;
  state: "reading" | "added" | "review" | "failed" | "duplicate" | "dismissed";
  read: SheetRead | null;
  reviewed: boolean;
  total: number;
};

/** null قبل تشغيل ملف الواتساب */
export async function getPhotos() {
  const [me, db] = await Promise.all([requireOwner(), createClient()]);
  if (!me.org.sheet_on) redirect("/sell");
  const { data, error } = await db.rpc("sheet_photos");
  if (error && error.code !== "PGRST202") throw new Error(`تعذر قراءة صور الواتساب: ${error.message}`);
  return { me, db, data: error ? null : (data as { phones: { barber_id: string; phone: string }[]; photos: Item[] }) };
}
