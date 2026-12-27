import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseEnv } from "./env";

/** اتصال باسم المستخدم الحالي، فتنطبق عليه صلاحيات RLS. أنشئه من جديد لكل طلب. */
export async function createClient() {
  const store = await cookies(); // قبل المفاتيح، عشان البناء ما يحتاجها
  const { url, key } = supabaseEnv();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // الصفحات ما تقدر تكتب الكوكيز. تجديد الجلسة يصير في proxy.ts
        }
      },
    },
  });
}
