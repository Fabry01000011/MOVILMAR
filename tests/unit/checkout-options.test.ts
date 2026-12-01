import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const mp = vi.hoisted(() => ({ configured: false }));
vi.mock("@/lib/mercadopago", () => ({
  isMercadoPagoConfigured: () => mp.configured,
}));
const { checkoutOptions } = await import("@/features/checkout/options");

const settings = {
  pickupEnabled: true,
  shippingEnabled: true,
  mercadopagoEnabled: true,
  bankTransferEnabled: true,
  cashOnPickupEnabled: true,
  bankTransferHolder: null as string | null,
  bankTransferAlias: null as string | null,
  bankTransferCbu: null as string | null,
} as Parameters<typeof checkoutOptions>[0];

describe("checkoutOptions", () => {
  it("never offers Mercado Pago without credentials nor transfers without bank data", () => {
    mp.configured = false;
    const o = checkoutOptions(settings);
    expect(o.payment).toEqual(["cash_on_pickup"]);
    expect(o.missing.join(" ")).toContain("Mercado Pago");
    expect(o.missing.join(" ")).toContain("Transferencia");
  });

  it("hides shipping when the only way to pay is cash at pickup", () => {
    mp.configured = false;
    expect(checkoutOptions(settings).delivery).toEqual(["pickup"]);
  });

  it("offers everything once credentials and bank data exist", () => {
    mp.configured = true;
    const o = checkoutOptions({
      ...settings,
      bankTransferHolder: "Movilmar",
      bankTransferAlias: "movilmar.ok",
    });
    expect(o.payment).toEqual([
      "mercadopago",
      "bank_transfer",
      "cash_on_pickup",
    ]);
    expect(o.delivery).toEqual(["pickup", "shipping"]);
    expect(o.missing).toEqual([]);
  });

  it("drops cash when pickup is disabled", () => {
    mp.configured = true;
    expect(
      checkoutOptions({ ...settings, pickupEnabled: false }).payment,
    ).toEqual(["mercadopago"]);
  });
});
