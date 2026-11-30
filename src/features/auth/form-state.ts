import type { z } from "zod";

/** Serializable result returned by auth server actions to useActionState. */
export type FormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<Record<string, string>>;
  /** Echo of non-secret inputs so the form can be refilled after an error. */
  values?: Partial<Record<string, string>>;
};

export const initialFormState: FormState = { status: "idle" };

const SECRET_FIELDS = new Set(["password", "confirmPassword"]);

/** Non-secret text inputs from the submitted form. Passwords are never echoed. */
export function submittedValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (
      typeof value === "string" &&
      !SECRET_FIELDS.has(key) &&
      !key.startsWith("$")
    ) {
      values[key] = value.slice(0, 254);
    }
  }
  return values;
}

export function validationError(
  error: z.ZodError,
  formData?: FormData,
): FormState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !(key in fieldErrors)) {
      fieldErrors[key] = issue.message;
    }
  }
  return {
    status: "error",
    message: "Revisá los datos ingresados.",
    fieldErrors,
    values: formData ? submittedValues(formData) : undefined,
  };
}
