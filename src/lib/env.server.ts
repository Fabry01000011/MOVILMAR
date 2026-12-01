import "server-only";
import { z } from "zod";

/**
 * Server-only secrets. Importing this module from a Client Component fails
 * the build thanks to `server-only`, which keeps secrets out of the bundle.
 *
 * Optional integrations must never take the whole store down: a blank or
 * malformed optional value counts as "not configured" (that feature stays
 * off) and is reported once in the logs, without printing the value.
 */

/** Blank -> undefined; otherwise must pass `check` or it is ignored with a warning. */
function optionalSecret(
  name: string,
  check: (v: string) => boolean,
  rule: string,
) {
  return z
    .string()
    .optional()
    .transform((raw) => {
      const value = raw?.trim();
      if (!value) return undefined;
      if (!check(value)) {
        console.warn(`[env] ${name} ignored: ${rule}`);
        return undefined;
      }
      return value;
    });
}

const serverEnvSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(1),
  MERCADOPAGO_ACCESS_TOKEN: optionalSecret(
    "MERCADOPAGO_ACCESS_TOKEN",
    (v) => /^(APP_USR|TEST)-[\w-]{20,}$/.test(v),
    "expected an access token starting with APP_USR- (or TEST- for testing)",
  ),
  MERCADOPAGO_WEBHOOK_SECRET: optionalSecret(
    "MERCADOPAGO_WEBHOOK_SECRET",
    (v) => v.length >= 16,
    "expected the webhook secret from the Mercado Pago dashboard",
  ),
  CRON_SECRET: optionalSecret(
    "CRON_SECRET",
    (v) => v.length >= 32,
    "must be at least 32 characters",
  ),
  RESEND_API_KEY: optionalSecret(
    "RESEND_API_KEY",
    (v) => /^re_[\w-]{10,}$/.test(v),
    "expected a Resend API key (re_...)",
  ),
  EMAIL_FROM: optionalSecret(
    "EMAIL_FROM",
    (v) =>
      /^[^<>@]+<[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>$/.test(v) ||
      /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(v),
    'expected "Movilmar <pedidos@dominio.com>" or a plain address',
  ),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedServerEnv: ServerEnv | undefined;

export function getServerEnv(): ServerEnv {
  cachedServerEnv ??= serverEnvSchema.parse(process.env);
  return cachedServerEnv;
}
