import { timingSafeEqual } from "node:crypto";

/**
 * True when `header` is exactly "Bearer <secret>". Constant-time for equal
 * lengths; an unset secret never authorizes (fails closed).
 */
export function isAuthorizedBearer(
  header: string | null,
  secret: string | undefined,
): boolean {
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header ?? "");
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}
