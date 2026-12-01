import { describe, expect, it } from "vitest";
import {
  normalizeWhatsapp,
  settingsInputSchema,
  type SettingsInput,
} from "@/features/settings/schema";

const base: SettingsInput = {
  pickupHours: "Lunes a viernes de 10 a 19",
  contactEmail: "",
  whatsapp: "",
  instagramUrl: "",
  facebookUrl: "",
  pickupEnabled: true,
  shippingEnabled: true,
  mercadopagoEnabled: true,
  bankTransferEnabled: false,
  cashOnPickupEnabled: true,
  bankTransferHolder: "",
  bankTransferBank: "",
  bankTransferAlias: "",
  bankTransferCbu: "",
};

describe("normalizeWhatsapp", () => {
  it.each([
    ["11 5555-6666", "5491155556666"],
    ["+54 9 11 5555 6666", "5491155556666"],
    ["011 5555 6666", "5491155556666"],
  ])("%s -> %s", (input, out) => expect(normalizeWhatsapp(input)).toBe(out));
});

describe("settingsInputSchema", () => {
  it("accepts the defaults", () => {
    expect(settingsInputSchema.safeParse(base).success).toBe(true);
  });

  it("requires holder and alias or CBU to offer transfers", () => {
    expect(
      settingsInputSchema.safeParse({ ...base, bankTransferEnabled: true })
        .success,
    ).toBe(false);
    const ok = settingsInputSchema.safeParse({
      ...base,
      bankTransferEnabled: true,
      bankTransferHolder: "Movilmar SRL",
      bankTransferAlias: "movilmar.tienda",
    });
    expect(ok.success).toBe(true);
  });

  it("normalizes the CBU and checks its length", () => {
    const r = settingsInputSchema.parse({
      ...base,
      bankTransferCbu: "0000003 1000 0000 0000 000",
    });
    expect(r.bankTransferCbu).toBe("0000003100000000000000");
    expect(
      settingsInputSchema.safeParse({ ...base, bankTransferCbu: "123" })
        .success,
    ).toBe(false);
  });

  it("needs at least one delivery method", () => {
    expect(
      settingsInputSchema.safeParse({
        ...base,
        pickupEnabled: false,
        shippingEnabled: false,
      }).success,
    ).toBe(false);
  });

  it("only accepts https links for social networks", () => {
    expect(
      settingsInputSchema.safeParse({
        ...base,
        instagramUrl: "instagram.com/movilmar",
      }).success,
    ).toBe(false);
    expect(
      settingsInputSchema.safeParse({
        ...base,
        instagramUrl: "https://instagram.com/movilmar",
      }).success,
    ).toBe(true);
  });
});
