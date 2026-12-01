import { describe, expect, it } from "vitest";
import {
  decodeCartCookie,
  MAX_CART_LINES,
  encodeCartCookie,
  mergeLines,
  setLine,
} from "@/features/cart/lines";

const A = "3389ef6b-a1a5-4fba-a1fe-e2e4dd8b0a5f";
const B = "92b64625-ee00-4cd5-b329-3a87b955ce41";

describe("cart cookie", () => {
  it("round-trips", () => {
    const lines = [
      { variantId: A, quantity: 2 },
      { variantId: B, quantity: 1 },
    ];
    expect(decodeCartCookie(encodeCartCookie(lines))).toEqual(lines);
  });

  it("drops anything that is not a valid line and caps quantities", () => {
    expect(
      decodeCartCookie(`${A}:2,nope:1,${B}:0,${B}:x,${A}:500,<script>:1`),
    ).toEqual([{ variantId: A, quantity: 99 }]);
    expect(decodeCartCookie(undefined)).toEqual([]);
  });

  it("ignores lines past the cap in a tampered cookie", () => {
    const ids = Array.from(
      { length: MAX_CART_LINES + 20 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    const decoded = decodeCartCookie(ids.map((id) => `${id}:1`).join(","));
    expect(decoded).toHaveLength(MAX_CART_LINES);
    expect(decoded[0]?.variantId).toBe(ids[0]);
  });
});

describe("cart line helpers", () => {
  it("merges a guest cart into an account cart by adding quantities", () => {
    expect(
      mergeLines(
        [{ variantId: A, quantity: 1 }],
        [
          { variantId: A, quantity: 2 },
          { variantId: B, quantity: 1 },
        ],
      ),
    ).toEqual([
      { variantId: A, quantity: 3 },
      { variantId: B, quantity: 1 },
    ]);
  });

  it("sets, keeps the position of, and removes lines", () => {
    const start = [
      { variantId: A, quantity: 1 },
      { variantId: B, quantity: 1 },
    ];
    expect(setLine(start, A, 4)).toEqual([
      { variantId: A, quantity: 4 },
      { variantId: B, quantity: 1 },
    ]);
    expect(setLine(start, A, 0)).toEqual([{ variantId: B, quantity: 1 }]);
  });
});
