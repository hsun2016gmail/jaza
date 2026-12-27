import "server-only";

export function supabaseEnv() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL و SUPABASE_PUBLISHABLE_KEY ناقصة. انظر .env.example");
  }
  return { url, key };
}
