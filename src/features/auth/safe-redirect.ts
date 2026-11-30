/**
 * Returns a same-origin relative path to redirect to after authentication,
 * or the fallback when `next` is missing or unsafe.
 *
 * Prevents open redirects: only paths that start with a single "/" are
 * accepted. "//evil.com", "/\evil.com" and absolute URLs are rejected
 * because browsers treat them as other origins.
 */
export function safeRedirectPath(
  next: string | null | undefined,
  fallback = "/",
): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  return next;
}
