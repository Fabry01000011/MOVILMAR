import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Anonymous, cookie-less client for public catalog reads.
 *
 * It never sees a user session, so its results are identical for every
 * visitor and can be stored in the shared `use cache` layer. RLS applies as
 * the `anon` role. Never use it for anything user-specific.
 */
export function createSupabasePublicClient() {
  const env = getPublicEnv();
  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  );
}
