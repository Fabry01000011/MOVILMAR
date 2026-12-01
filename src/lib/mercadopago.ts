import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getServerEnv } from "./env.server";

/**
 * Mercado Pago REST client (Checkout Pro). Plain fetch + Zod instead of the
 * SDK: three endpoints, typed responses, explicit timeouts.
 *
 * Docs (checked 2026-11-30):
 *   POST /checkout/preferences      create a Checkout Pro preference
 *   GET  /v1/payments/{id}          payment as Mercado Pago sees it
 *   GET  /v1/payments/search        payments by external_reference
 *   Webhook signature: HMAC-SHA256 over "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"
 *
 * Nothing here is simulated: without credentials, isMercadoPagoConfigured()
 * is false and the storefront does not offer Mercado Pago at all.
 */

const API = "https://api.mercadopago.com";
const TIMEOUT_MS = 10_000;

export class MercadoPagoError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "MercadoPagoError";
  }
}

export function isMercadoPagoConfigured(): boolean {
  const env = getServerEnv();
  return Boolean(
    env.MERCADOPAGO_ACCESS_TOKEN && env.MERCADOPAGO_WEBHOOK_SECRET,
  );
}

function accessToken(): string {
  const token = getServerEnv().MERCADOPAGO_ACCESS_TOKEN;
  if (!token) throw new MercadoPagoError("MERCADOPAGO_ACCESS_TOKEN is not set");
  return token;
}

async function call<T>(
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken()}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!response.ok) {
    // Never log the token; the body explains the error (e.g. invalid_items).
    const body = await response.text().catch(() => "");
    throw new MercadoPagoError(
      `${init.method ?? "GET"} ${path} -> ${response.status}: ${body.slice(0, 300)}`,
      response.status,
    );
  }
  const parsed = schema.safeParse(await response.json());
  if (!parsed.success)
    throw new MercadoPagoError(`unexpected response from ${path}`);
  return parsed.data;
}

// --- Preferences -------------------------------------------------------------

export type PreferenceInput = {
  orderId: string;
  orderNumber: string;
  items: { sku: string; title: string; quantity: number; unitCents: number }[];
  payer: { firstName: string; lastName: string; email: string };
  expiresAt: Date;
  siteUrl: string;
};

const preferenceResponse = z.object({ id: z.string(), init_point: z.url() });

/**
 * Creates the Checkout Pro preference for an order. The amount comes from the
 * order lines (database prices); the preference expires with the stock
 * reservation, so nobody can pay after the units were released.
 */
export async function createPreference(input: PreferenceInput) {
  const site = input.siteUrl.replace(/\/$/, "");
  const https = site.startsWith("https://");
  const resultUrl = `${site}/checkout/resultado?pedido=${input.orderId}`;

  return call("/checkout/preferences", preferenceResponse, {
    method: "POST",
    // Same order -> same key: a retried request cannot create two preferences.
    headers: {
      "X-Idempotency-Key": `pref-${input.orderId}-${input.expiresAt.getTime()}`,
    },
    body: JSON.stringify({
      items: input.items.map((i) => ({
        id: i.sku,
        title: i.title.slice(0, 250),
        quantity: i.quantity,
        currency_id: "ARS",
        unit_price: i.unitCents / 100,
      })),
      payer: {
        name: input.payer.firstName,
        surname: input.payer.lastName,
        email: input.payer.email,
      },
      external_reference: input.orderId,
      statement_descriptor: "MOVILMAR",
      // Mercado Pago only accepts https callbacks; local development has none.
      ...(https
        ? {
            back_urls: {
              success: resultUrl,
              pending: resultUrl,
              failure: resultUrl,
            },
            auto_return: "approved",
            notification_url: `${site}/api/webhooks/mercadopago`,
          }
        : {}),
      expires: true,
      expiration_date_from: new Date().toISOString(),
      expiration_date_to: input.expiresAt.toISOString(),
      payment_methods: {
        // Rapipago / Pago Fácil credit days later, after the reservation ends.
        excluded_payment_types: [{ id: "ticket" }],
      },
      metadata: { order_number: input.orderNumber },
    }),
  });
}

// --- Payments ----------------------------------------------------------------

const payment = z.object({
  id: z.union([z.number(), z.string()]).transform(String),
  status: z.string(),
  status_detail: z.string().nullish(),
  transaction_amount: z.number(),
  currency_id: z.string().nullish(),
  external_reference: z.string().nullish(),
  date_approved: z.string().nullish(),
  payment_method_id: z.string().nullish(),
  payment_type_id: z.string().nullish(),
});
export type MercadoPagoPayment = z.infer<typeof payment>;

export function getPayment(paymentId: string) {
  if (!/^\d{1,20}$/.test(paymentId))
    throw new MercadoPagoError("invalid payment id");
  return call(`/v1/payments/${paymentId}`, payment);
}

export async function searchPaymentsByOrder(orderId: string) {
  const result = await call(
    `/v1/payments/search?external_reference=${encodeURIComponent(orderId)}&sort=date_created&criteria=desc`,
    z.object({ results: z.array(payment) }),
  );
  return result.results;
}

/** Pesos with decimals -> integer cents, without float drift (12.3 -> 1230). */
export function amountToCents(amount: number): number {
  return Math.round(amount * 100);
}

/** Only what the backoffice needs to audit a payment: no card data, no payer PII. */
export function paymentAuditPayload(p: MercadoPagoPayment) {
  return {
    id: p.id,
    status: p.status,
    status_detail: p.status_detail ?? null,
    transaction_amount: p.transaction_amount,
    currency_id: p.currency_id ?? null,
    date_approved: p.date_approved ?? null,
    payment_method_id: p.payment_method_id ?? null,
    payment_type_id: p.payment_type_id ?? null,
  };
}

// --- Webhook signature ------------------------------------------------------

/**
 * Verifies the x-signature header ("ts=...,v1=<hex hmac>"). Parts that are
 * missing from the notification are left out of the manifest, as documented.
 */
export function verifyWebhookSignature(params: {
  signature: string | null;
  requestId: string | null;
  dataId: string | null;
  secret: string;
}): boolean {
  if (!params.signature) return false;
  const parts = Object.fromEntries(
    params.signature.split(",").map((part) => {
      const [k, ...v] = part.split("=");
      return [k?.trim(), v.join("=").trim()];
    }),
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return false;

  let manifest = "";
  if (params.dataId) manifest += `id:${params.dataId.toLowerCase()};`;
  if (params.requestId) manifest += `request-id:${params.requestId};`;
  manifest += `ts:${ts};`;

  const expected = createHmac("sha256", params.secret)
    .update(manifest)
    .digest();
  const received = Buffer.from(v1, "hex");
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}
