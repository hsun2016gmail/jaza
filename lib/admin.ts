import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

/**
 * اتصال بالمفتاح السري: يتجاوز كل صلاحيات RLS. استخدمه فقط لإدارة حسابات الكاشير،
 * وبعد requireOwner والتأكد أن الهدف من نفس المنشأة.
 */
export function createAdminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  return createClient(supabaseEnv().url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
