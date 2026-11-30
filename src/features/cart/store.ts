import "server-only";
import { cookies } from "next/headers";
import { getSessionUser } from "@/features/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type CartLine,
  decodeCartCookie,
  encodeCartCookie,
  mergeLines,
  setLine,
} from "./lines";

/**
 * Where a cart lives:
 *   - guests: an httpOnly cookie with "variant:qty" pairs (no prices);
 *   - signed-in users: carts/cart_items, protected by RLS (own cart only).
 * Writes (set/clear/merge) are only valid inside Server Actions or Route
 * Handlers, where cookies can be modified.
 */

const COOKIE = "mm_cart";
const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
};

async function readGuestLines(): Promise<CartLine[]> {
  return decodeCartCookie((await cookies()).get(COOKIE)?.value);
}

async function writeGuestLines(lines: CartLine[]) {
  const jar = await cookies();
  if (lines.length === 0) jar.delete(COOKIE);
  else jar.set(COOKIE, encodeCartCookie(lines), COOKIE_OPTIONS);
}

async function readAccountLines(): Promise<CartLine[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("cart_items")
    .select("variant_id, quantity, created_at")
    .order("created_at");
  if (error) throw new Error(`cart read failed: ${error.message}`);
  return data.map((r) => ({ variantId: r.variant_id, quantity: r.quantity }));
}

async function ensureCartId(userId: string): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("carts")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (existing) return existing.id;
  const { data, error } = await supabase
    .from("carts")
    .insert({ user_id: userId })
    .select("id")
    .single();
  if (error) {
    // Two tabs may race to create it: read again before failing.
    const { data: again } = await supabase
      .from("carts")
      .select("id")
      .eq("user_id", userId)
      .maybeSingle();
    if (again) return again.id;
    throw new Error(`cart create failed: ${error.message}`);
  }
  return data.id;
}

async function writeAccountLines(
  userId: string,
  next: CartLine[],
  previous: CartLine[],
) {
  const supabase = await createSupabaseServerClient();
  const cartId = await ensureCartId(userId);
  const keep = new Set(next.map((l) => l.variantId));
  const removed = previous
    .filter((l) => !keep.has(l.variantId))
    .map((l) => l.variantId);
  if (removed.length > 0) {
    const { error } = await supabase
      .from("cart_items")
      .delete()
      .eq("cart_id", cartId)
      .in("variant_id", removed);
    if (error) throw new Error(`cart delete failed: ${error.message}`);
  }
  if (next.length > 0) {
    const { error } = await supabase.from("cart_items").upsert(
      next.map((l) => ({
        cart_id: cartId,
        variant_id: l.variantId,
        quantity: l.quantity,
      })),
      { onConflict: "cart_id,variant_id" },
    );
    if (error) throw new Error(`cart write failed: ${error.message}`);
  }
}

/** Lines of the current visitor's cart (read-only; safe in Server Components). */
export async function readCartLines(): Promise<CartLine[]> {
  const user = await getSessionUser();
  if (!user) return readGuestLines();
  // A guest cart not merged yet (e.g. signed in by email link) still shows up.
  const [account, guest] = await Promise.all([
    readAccountLines(),
    readGuestLines(),
  ]);
  return guest.length > 0 ? mergeLines(account, guest) : account;
}

/** Moves a guest cart into the account cart of `userId`. Never throws. */
export async function mergeGuestCartFor(userId: string): Promise<void> {
  try {
    const guest = await readGuestLines();
    if (guest.length === 0) return;
    const account = await readAccountLines();
    await writeAccountLines(userId, mergeLines(account, guest), account);
    await writeGuestLines([]);
  } catch (error) {
    // Losing the merge must never block signing in; the guest cookie stays.
    console.error("guest cart merge failed", {
      message: (error as Error).message,
    });
  }
}

async function mergeGuestCart(): Promise<void> {
  const user = await getSessionUser();
  if (user) await mergeGuestCartFor(user.id);
}

/** Sets a line's quantity (0 removes it). Returns the resulting lines. */
export async function setCartLine(
  variantId: string,
  quantity: number,
): Promise<CartLine[]> {
  const user = await getSessionUser();
  if (!user) {
    const next = setLine(await readGuestLines(), variantId, quantity);
    await writeGuestLines(next);
    return next;
  }
  await mergeGuestCart();
  const current = await readAccountLines();
  const next = setLine(current, variantId, quantity);
  await writeAccountLines(user.id, next, current);
  return next;
}

export async function clearCart(): Promise<void> {
  await writeGuestLines([]);
  const user = await getSessionUser();
  if (!user) return;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("carts")
    .delete()
    .eq("user_id", user.id);
  if (error) throw new Error(`cart clear failed: ${error.message}`);
}
