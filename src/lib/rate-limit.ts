import "server-only";
import { createHmac } from "node:crypto";
import { getServerEnv } from "@/lib/env.server";
import { createSupabaseSecretClient } from "@/lib/supabase/admin";

export type RateLimit = { bucket: string; max: number; windowSeconds: number };

/**
 * The client's IP as seen by Vercel. Vercel overwrites X-Forwarded-For with
 * the real client address (external values are not forwarded), so the first
 * entry is trustworthy there. Off Vercel (local dev) it may be absent.
 */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || null;
}

/**
 * Opaque, non-reversible key for an IP. A plain hash of an IPv4 address can
 * be brute-forced, so it is keyed with a server secret.
 */
export function rateLimitKey(ip: string | null, secret: string): string {
  return createHmac("sha256", secret)
    .update(`rate-limit:${ip ?? "unknown"}`)
    .digest("base64url");
}

/**
 * True when the caller is within every limit. Fails open: if the counter
 * cannot be reached, a real customer must still be able to buy (the stock
 * itself stays protected by the database either way).
 */
export async function withinRateLimits(
  headers: Headers,
  limits: readonly RateLimit[],
): Promise<boolean> {
  const key = rateLimitKey(
    clientIp(headers),
    getServerEnv().SUPABASE_SECRET_KEY,
  );
  const supabase = createSupabaseSecretClient();
  try {
    const results = await Promise.all(
      limits.map(async (l) => {
        const { data, error } = await supabase.rpc("rate_limit_hit", {
          p_bucket: l.bucket,
          p_key: key,
          p_max: l.max,
          p_window_seconds: l.windowSeconds,
        });
        if (error) throw new Error(error.message);
        return data === true;
      }),
    );
    return results.every(Boolean);
  } catch (error) {
    console.error(
      "rate limit check failed (allowing request)",
      (error as Error).message,
    );
    return true;
  }
}
