import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type SessionUser = { id: string; email: string | null };

/**
 * Verified user for this request (JWT signature checked by getClaims), or
 * null. Memoized per request so layouts and pages share one lookup.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return null;
  const email =
    typeof data.claims.email === "string" ? data.claims.email : null;
  return { id: data.claims.sub, email };
});

export async function requireUser(next: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/ingresar?next=${encodeURIComponent(next)}`);
  return user;
}

/**
 * Server-side admin gate for pages and server actions. The database repeats
 * the check (RLS + is_admin() inside admin RPCs), so a bypass here would
 * still not expose data; this layer gives a correct UX and fails closed.
 */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser("/admin");
  if (!(await isCurrentUserAdmin())) redirect("/");
  return user;
}

/**
 * True when the signed-in user has the admin role (checked in the database).
 * For showing admin shortcuts only: authorization still happens in
 * requireAdmin(), RLS and the admin RPCs. Fails closed on any error.
 */
export const isCurrentUserAdmin = cache(async (): Promise<boolean> => {
  const user = await getSessionUser();
  if (!user) return false;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("is_admin");
  return !error && data === true;
});
