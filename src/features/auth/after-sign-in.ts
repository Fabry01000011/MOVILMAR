import "server-only";
import { mergeGuestCartFor } from "@/features/cart/store";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Runs right after a successful sign-in (password, email link or Google):
 *   - the guest cart joins the account cart;
 *   - guest orders placed with the same VERIFIED email join the account
 *     (the database reads the email from Supabase Auth, not from us).
 * Neither step may block signing in, so failures are only logged.
 */
export async function afterSignIn(userId: string): Promise<void> {
  await mergeGuestCartFor(userId);
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("account_claim_guest_orders");
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error("claim guest orders failed", {
      message: (error as Error).message,
    });
  }
}
