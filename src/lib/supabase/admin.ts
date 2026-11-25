import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";
import { getServerEnv } from "@/lib/env.server";
import type { Database } from "@/types/database";

/**
 * Privileged client that BYPASSES Row Level Security.
 *
 * Only for trusted server-side flows that have no end-user session or that
 * must act on behalf of the system: checkout order creation, Mercado Pago
 * webhooks, reconciliation cron and guest order lookups by token.
 * Never use it to serve admin panel requests: those run with the admin's
 * own session so that RLS and `is_admin()` checks still apply.
 */
export function createSupabaseSecretClient() {
  return createClient<Database>(
    getPublicEnv().NEXT_PUBLIC_SUPABASE_URL,
    getServerEnv().SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
