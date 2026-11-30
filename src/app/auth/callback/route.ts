import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeRedirectPath } from "@/features/auth/safe-redirect";
import { mergeGuestCartFor } from "@/features/cart/store";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const OTP_TYPES: ReadonlySet<string> = new Set<EmailOtpType>([
  "signup",
  "recovery",
  "email_change",
  "email",
  "invite",
  "magiclink",
]);

/**
 * Lands every auth email link and the Google OAuth redirect.
 * - `code`: PKCE flow (OAuth and default email templates).
 * - `token_hash` + `type`: email templates that link here directly; works
 *   even when the link is opened in a different browser than the sign-up.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeRedirectPath(searchParams.get("next"), "/mi-cuenta");
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      if (data.user) await mergeGuestCartFor(data.user.id);
      return NextResponse.redirect(new URL(next, origin));
    }
  } else if (tokenHash && type && OTP_TYPES.has(type)) {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType,
    });
    if (!error) {
      if (data.user) await mergeGuestCartFor(data.user.id);
      return NextResponse.redirect(new URL(next, origin));
    }
  }

  return NextResponse.redirect(new URL("/ingresar?error=enlace", origin));
}
