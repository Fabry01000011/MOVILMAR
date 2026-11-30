import { describe, expect, it } from "vitest";
import { whatsappLink } from "@/features/orders/whatsapp";

describe("whatsappLink", () => {
  it.each([
    ["11 5555-6666", "5491155556666"],
    ["011 5555-6666", "5491155556666"],
    ["+54 9 11 5555 6666", "5491155556666"],
    ["+54 11 5555 6666", "5491155556666"],
    ["0054 9 351 555 6666", "5493515556666"],
  ])("normalizes %s", (input, expected) => {
    expect(whatsappLink(input)).toBe(`https://wa.me/${expected}`);
  });

  it("refuses numbers it would have to guess", () => {
    expect(whatsappLink("011 15 5555-6666")).toBeNull();
    expect(whatsappLink("5555-6666")).toBeNull();
  });

  it("encodes the prefilled message", () => {
    expect(whatsappLink("1155556666", "Hola Ana, tu pedido MM-1001")).toBe(
      "https://wa.me/5491155556666?text=Hola%20Ana%2C%20tu%20pedido%20MM-1001",
    );
  });
});
