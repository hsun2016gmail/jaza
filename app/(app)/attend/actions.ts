"use server";

import { revalidatePath } from "next/cache";
import { requireMe } from "@/lib/auth";
import { problemText } from "@/lib/attendance";
import { logError } from "@/lib/log-error";
import { createClient } from "@/lib/supabase";

/** المسافة والوقت ينحسبان في قاعدة البيانات. يرجع رسالة، أو فاضي إذا انحفظ. */
export async function attend(entering: boolean, lat: number, lng: number, accuracy: number): Promise<string> {
  await requireMe();
  const { data, error } = await (await createClient()).rpc("attend", { p_in: entering, p_lat: lat, p_lng: lng, p_accuracy: accuracy });
  if (error) {
    logError("attend", error);
    return problemText("error");
  }
  if (!data.problem) revalidatePath("/attend");
  return problemText(data.problem, data.distance);
}
