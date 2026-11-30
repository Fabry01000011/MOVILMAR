import { z } from "zod";

const email = z
  .email("Ingresá un correo válido")
  .trim()
  .toLowerCase()
  .max(254, "El correo es demasiado largo");

// Supabase enforces its own minimum (configurable in the dashboard). Keep
// both in sync: 8 is the value recommended for the project.
const newPassword = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres")
  .max(72, "La contraseña no puede superar 72 caracteres");

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Ingresá tu contraseña").max(72),
});

export const signUpSchema = z
  .object({
    firstName: z.string().trim().min(1, "Ingresá tu nombre").max(80),
    lastName: z.string().trim().min(1, "Ingresá tu apellido").max(80),
    email,
    password: newPassword,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

export const passwordResetRequestSchema = z.object({ email });

export const newPasswordSchema = z
  .object({ password: newPassword, confirmPassword: z.string() })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });
