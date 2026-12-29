"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase";

export async function switchPrep(on: boolean) {
  const me = await requireOwner();
  const { error } = await (await createClient()).from("organizations").update({ prep_on: on === true }).eq("id", me.org.id).select("id").single();
  if (error) throw new Error(`تعذر حفظ شاشة التحضير: ${error.message}`);
  revalidatePath("/", "layout"); // القائمة تتغير معها
}
