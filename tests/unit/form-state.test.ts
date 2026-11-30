import { describe, expect, it } from "vitest";
import { z } from "zod";
import { submittedValues, validationError } from "@/features/auth/form-state";

describe("submittedValues", () => {
  it("never echoes passwords back to the browser", () => {
    const formData = new FormData();
    formData.set("email", "ana@example.com");
    formData.set("password", "secreto123");
    formData.set("confirmPassword", "secreto123");
    formData.set("$ACTION_ID_abc", "internal");

    expect(submittedValues(formData)).toEqual({ email: "ana@example.com" });
  });
});

describe("validationError", () => {
  it("keeps the first message per field", () => {
    const result = z
      .object({ email: z.email("correo inválido").min(50, "muy corto") })
      .safeParse({ email: "x" });
    if (result.success) throw new Error("expected failure");

    const state = validationError(result.error);
    expect(state.status).toBe("error");
    expect(state.fieldErrors?.email).toBe("correo inválido");
  });
});
