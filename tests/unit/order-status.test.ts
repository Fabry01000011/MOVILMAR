import { describe, expect, it } from "vitest";
import {
  availableOrderActions,
  canConfirmManualPayment,
  NEXT_ORDER_STATUS,
  ORDER_STATUSES,
} from "@/features/orders/status";

const order = {
  status: "pending" as const,
  paymentStatus: "pending" as const,
  paymentMethod: "bank_transfer" as const,
  deliveryMethod: "pickup" as const,
};

describe("NEXT_ORDER_STATUS", () => {
  // Same table as app_private.order_status_transition_allowed (commerce_functions migration).
  it("mirrors the database transition rules", () => {
    expect(NEXT_ORDER_STATUS).toEqual({
      pending: ["confirmed", "cancelled", "expired"],
      expired: ["confirmed", "cancelled"],
      confirmed: ["preparing", "cancelled"],
      preparing: ["ready_for_pickup", "shipped", "cancelled"],
      ready_for_pickup: ["delivered", "cancelled"],
      shipped: ["delivered"],
      delivered: [],
      cancelled: [],
    });
    expect(Object.keys(NEXT_ORDER_STATUS).sort()).toEqual(
      [...ORDER_STATUSES].sort(),
    );
  });
});

describe("availableOrderActions", () => {
  it("does not offer confirming an unpaid transfer, nor expiring by hand", () => {
    expect(availableOrderActions(order)).toEqual(["cancelled"]);
  });

  it("lets cash-on-pickup orders be confirmed before payment", () => {
    expect(
      availableOrderActions({ ...order, paymentMethod: "cash_on_pickup" }),
    ).toContain("confirmed");
  });

  it("offers pickup or shipping according to the delivery method", () => {
    const preparing = {
      ...order,
      status: "preparing" as const,
      paymentStatus: "approved" as const,
    };
    expect(availableOrderActions(preparing)).toEqual([
      "ready_for_pickup",
      "cancelled",
    ]);
    expect(
      availableOrderActions({ ...preparing, deliveryMethod: "shipping" }),
    ).toEqual(["shipped", "cancelled"]);
  });

  it("offers nothing on final states", () => {
    expect(availableOrderActions({ ...order, status: "delivered" })).toEqual(
      [],
    );
    expect(availableOrderActions({ ...order, status: "cancelled" })).toEqual(
      [],
    );
  });
});

describe("canConfirmManualPayment", () => {
  it("only for unpaid transfer or cash orders that are not cancelled", () => {
    expect(canConfirmManualPayment(order)).toBe(true);
    expect(
      canConfirmManualPayment({ ...order, paymentMethod: "mercadopago" }),
    ).toBe(false);
    expect(
      canConfirmManualPayment({ ...order, paymentStatus: "approved" }),
    ).toBe(false);
    expect(canConfirmManualPayment({ ...order, status: "cancelled" })).toBe(
      false,
    );
  });
});
