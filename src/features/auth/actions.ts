"use server";

import { redirect } from "next/navigation";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type FormState, submittedValues, validationError } from "./form-state";
import { mergeGuestCartFor } from "@/features/cart/store";
import { safeRedirectPath } from "./safe-redirect";
import {
  newPasswordSchema,
  passwordResetRequestSchema,
  signInSchema,
  signUpSchema,
} from "./schemas";

function callbackUrl(next: string): string {
  const url = new URL("/auth/callback", getPublicEnv().NEXT_PUBLIC_SITE_URL);
  url.searchParams.set("next", next);
  return url.toString();
}

export async function signInWithPassword(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return validationError(parsed.error, formData);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // Same message for wrong email or password: do not reveal which accounts exist.
    if (error.code === "email_not_confirmed") {
      return {
        status: "error",
        message:
          "Confirmá tu correo con el enlace que te enviamos antes de ingresar.",
        values: submittedValues(formData),
      };
    }
    return {
      status: "error",
      message: "Correo o contraseña incorrectos.",
      values: submittedValues(formData),
    };
  }

  if (data.user) await mergeGuestCartFor(data.user.id);
  redirect(safeRedirectPath(formData.get("next")?.toString(), "/mi-cuenta"));
}

export async function signUpWithPassword(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return validationError(parsed.error, formData);

  const { email, password, firstName, lastName } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: callbackUrl("/mi-cuenta"),
      // Same keys Google returns, so one trigger fills the profile for both.
      data: { given_name: firstName, family_name: lastName },
    },
  });

  if (error) {
    const values = submittedValues(formData);
    if (error.code === "weak_password") {
      return {
        status: "error",
        message: "Elegí una contraseña más segura.",
        values,
      };
    }
    if (error.code === "over_email_send_rate_limit") {
      return {
        status: "error",
        message:
          "Se enviaron demasiados correos. Probá de nuevo en unos minutos.",
      };
    }
    return {
      status: "error",
      message: "No pudimos crear la cuenta. Probá de nuevo.",
    };
  }

  // Shown even if the email already exists (Supabase does not reveal it).
  return {
    status: "success",
    message:
      "Te enviamos un correo para confirmar tu cuenta. Revisá también la carpeta de spam.",
  };
}

export async function signInWithGoogle(formData: FormData): Promise<void> {
  const next = safeRedirectPath(formData.get("next")?.toString(), "/mi-cuenta");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl(next) },
  });

  if (error || !data.url) {
    redirect("/ingresar?error=google");
  }
  redirect(data.url);
}

export async function requestPasswordReset(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = passwordResetRequestSchema.safeParse({
    email: formData.get("email"),
  });
  if (!parsed.success) return validationError(parsed.error, formData);

  const supabase = await createSupabaseServerClient();
  // The result is ignored on purpose: the response must not reveal whether
  // the email is registered.
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: callbackUrl("/nueva-contrasena"),
  });

  return {
    status: "success",
    message:
      "Si el correo está registrado, vas a recibir un enlace para crear una nueva contraseña.",
  };
}

export async function updatePassword(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = newPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return validationError(parsed.error, formData);

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims) {
    return {
      status: "error",
      message: "El enlace venció. Pedí uno nuevo desde “Olvidé mi contraseña”.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });
  if (error) {
    if (error.code === "same_password") {
      return {
        status: "error",
        message: "La nueva contraseña debe ser distinta de la anterior.",
      };
    }
    return {
      status: "error",
      message: "No pudimos actualizar la contraseña. Probá de nuevo.",
    };
  }

  redirect("/mi-cuenta?contrasena=actualizada");
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
}
