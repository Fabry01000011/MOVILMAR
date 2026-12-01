import "server-only";
import { getServerEnv } from "./env.server";

/**
 * Transactional email through Resend's REST API (POST /emails).
 * Without RESEND_API_KEY and EMAIL_FROM nothing is sent and nothing is
 * pretended: isEmailConfigured() is false and callers skip.
 * Resend requires a verified sending domain for EMAIL_FROM.
 */

const TIMEOUT_MS = 10_000;

export class EmailError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "EmailError";
  }
}

export function isEmailConfigured(): boolean {
  const env = getServerEnv();
  return Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);
}

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string | null;
  /** Same key -> Resend sends once (24 h window, max 256 chars). */
  idempotencyKey: string;
};

export async function sendEmail(
  message: EmailMessage,
): Promise<{ id: string }> {
  const env = getServerEnv();
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM)
    throw new EmailError("email is not configured");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": message.idempotencyKey.slice(0, 256),
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
      ...(message.replyTo ? { reply_to: message.replyTo } : {}),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    // Never log the API key or the message body (customer data).
    throw new EmailError(
      `resend ${response.status}: ${body.slice(0, 200)}`,
      response.status,
    );
  }
  const data = (await response.json()) as { id?: unknown };
  return { id: typeof data.id === "string" ? data.id : "" };
}
