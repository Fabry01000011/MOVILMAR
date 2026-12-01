import { describe, expect, it } from "vitest";
import {
  addressInputSchema,
  profileInputSchema,
} from "@/features/account/schema";

const address = {
  label: "",
  recipientName: "Luz Gómez",
  phone: "11 4444-5555",
  street: "Av. Rivadavia",
  streetNumber: "5000",
  floorApartment: "",
  city: "CABA",
  province: "Ciudad Autónoma de Buenos Aires",
  postalCode: "C1424",
  notes: "",
};

describe("account schemas", () => {
  it("accepts a complete address and an empty optional phone in the profile", () => {
    expect(addressInputSchema.safeParse(address).success).toBe(true);
    expect(
      profileInputSchema.safeParse({
        firstName: "Luz",
        lastName: "Gómez",
        phone: "",
      }).success,
    ).toBe(true);
  });

  it("matches the database limits", () => {
    expect(
      addressInputSchema.safeParse({ ...address, postalCode: "123" }).success,
    ).toBe(false);
    expect(
      addressInputSchema.safeParse({ ...address, label: "x".repeat(41) })
        .success,
    ).toBe(false);
    expect(
      addressInputSchema.safeParse({ ...address, phone: "llamame" }).success,
    ).toBe(false);
    expect(
      addressInputSchema.safeParse({ ...address, street: "" }).success,
    ).toBe(false);
  });
});
