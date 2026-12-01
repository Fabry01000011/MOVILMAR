import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Guests open their order with a random token (only its SHA-256 is stored).
 * The token travels in the order link and in an httpOnly cookie, so the
 * buyer coming back from Mercado Pago sees the order without the token
 * ever being sent to Mercado Pago.
 */

const COOKIE = "mm_orders";
const MAX_REMEMBERED = 5;

export function newOrderToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function tokenMatches(
  token: string | null | undefined,
  storedHash: string,
): boolean {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const a = Buffer.from(hashToken(token), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function parse(value: string | undefined): [string, string][] {
  if (!value) return [];
  return value
    .split(",")
    .map((p) => p.split(":") as [string, string])
    .filter(
      ([id, t]) =>
        /^[0-9a-f-]{36}$/.test(id ?? "") && /^[A-Za-z0-9_-]{43}$/.test(t ?? ""),
    );
}

/** Remember an order token in this browser (Server Actions / Route Handlers only). */
export async function rememberOrder(orderId: string, token: string) {
  const jar = await cookies();
  const entries = parse(jar.get(COOKIE)?.value).filter(
    ([id]) => id !== orderId,
  );
  entries.unshift([orderId, token]);
  jar.set(
    COOKIE,
    entries
      .slice(0, MAX_REMEMBERED)
      .map((e) => e.join(":"))
      .join(","),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    },
  );
}

export async function rememberedToken(orderId: string): Promise<string | null> {
  const jar = await cookies();
  return (
    parse(jar.get(COOKIE)?.value).find(([id]) => id === orderId)?.[1] ?? null
  );
}
