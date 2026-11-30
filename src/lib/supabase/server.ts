import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Per-request server client bound to the visitor's session cookies.
 * Create a new one for every request; never share it across requests.
 */
export async function createSupabaseServerClient() {
  // cookies() first: it marks the render as request-time, so prerendering
  // stops here instead of evaluating env/client creation at build time.
  const cookieStore = await cookies();
  const env = getPublicEnv();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Components cannot write cookies. The proxy refreshes
            // the session on every request, so ignoring this is safe.
          }
        },
      },
    },
  );
}
