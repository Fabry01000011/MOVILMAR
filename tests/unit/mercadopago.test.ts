import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { amountToCents, verifyWebhookSignature } =
  await import("@/lib/mercadopago");

const secret = "test-secret";
function sign(manifest: string) {
  return createHmac("sha256", secret).update(manifest).digest("hex");
}

describe("verifyWebhookSignature", () => {
  it("accepts a correctly signed notification", () => {
    const v1 = sign("id:123456;request-id:abc-1;ts:1704908010;");
    expect(
      verifyWebhookSignature({
        signature: `ts=1704908010,v1=${v1}`,
        requestId: "abc-1",
        dataId: "123456",
        secret,
      }),
    ).toBe(true);
  });

  it("lowercases alphanumeric ids as documented", () => {
    const v1 = sign("id:ord01abc;request-id:r;ts:1;");
    expect(
      verifyWebhookSignature({
        signature: `ts=1,v1=${v1}`,
        requestId: "r",
        dataId: "ORD01ABC",
        secret,
      }),
    ).toBe(true);
  });

  it("omits missing parts from the manifest", () => {
    const v1 = sign("id:99;ts:5;");
    expect(
      verifyWebhookSignature({
        signature: `ts=5,v1=${v1}`,
        requestId: null,
        dataId: "99",
        secret,
      }),
    ).toBe(true);
  });

  it("rejects tampered ids, wrong secrets and malformed headers", () => {
    const v1 = sign("id:123456;request-id:abc-1;ts:1704908010;");
    const header = `ts=1704908010,v1=${v1}`;
    expect(
      verifyWebhookSignature({
        signature: header,
        requestId: "abc-1",
        dataId: "999999",
        secret,
      }),
    ).toBe(false);
    expect(
      verifyWebhookSignature({
        signature: header,
        requestId: "abc-1",
        dataId: "123456",
        secret: "other",
      }),
    ).toBe(false);
    expect(
      verifyWebhookSignature({
        signature: "ts=1",
        requestId: "abc-1",
        dataId: "123456",
        secret,
      }),
    ).toBe(false);
    expect(
      verifyWebhookSignature({
        signature: null,
        requestId: "abc-1",
        dataId: "123456",
        secret,
      }),
    ).toBe(false);
  });
});

describe("amountToCents", () => {
  it("avoids floating point drift", () => {
    expect(amountToCents(12.3)).toBe(1230);
    expect(amountToCents(0.07)).toBe(7);
    expect(amountToCents(15000)).toBe(1_500_000);
  });
});
