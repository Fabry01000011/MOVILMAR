import { formatArs } from "@/lib/money";

/**
 * Transactional email templates: plain functions -> { subject, html, text }.
 * Inline styles only (email clients ignore stylesheets). Every value that
 * comes from a buyer or the catalog is HTML-escaped.
 */

export type EmailKind =
  | "order_received"
  | "store_new_order"
  | "order_confirmed"
  | "ready_for_pickup"
  | "shipped"
  | "order_cancelled"
  | "order_expired"
  | "payment_refunded";

export type EmailOrder = {
  number: string;
  firstName: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  totalCents: number;
  paymentMethod: "mercadopago" | "bank_transfer" | "cash_on_pickup";
  deliveryMethod: "pickup" | "shipping";
  reservationExpiresAt: string;
  items: {
    name: string;
    variantLabel: string | null;
    quantity: number;
    lineCents: number;
  }[];
  customerNotes: string | null;
};

export type EmailStore = {
  name: string;
  address: string;
  pickupHours: string | null;
  whatsappUrl: string | null;
  bankAlias: string | null;
  bankCbu: string | null;
  bankHolder: string | null;
  bankName: string | null;
  /** Absolute URL of the PNG logo (mail clients do not render SVG). */
  logoUrl?: string | null;
};

export type EmailLinks = {
  /** Private order link (guest token) — only known when the order is created. */
  order?: string | null;
  account: string;
  admin: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const BLUE = "#005ae6"; // official logo blue
const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

function itemsBlock(order: EmailOrder) {
  const rows = order.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0">${i.quantity} × ${escapeHtml(i.name)}${
          i.variantLabel
            ? ` <span style="color:#667085">· ${escapeHtml(i.variantLabel)}</span>`
            : ""
        }</td><td style="padding:6px 0;text-align:right;white-space:nowrap">${formatArs(i.lineCents)}</td></tr>`,
    )
    .join("");
  const html = `<table role="presentation" width="100%" style="border-collapse:collapse;font-size:14px">${rows}<tr><td style="padding:10px 0 0;border-top:1px solid #e4e7ec;font-weight:700">Total</td><td style="padding:10px 0 0;border-top:1px solid #e4e7ec;text-align:right;font-weight:700">${formatArs(order.totalCents)}</td></tr></table>`;
  const text = [
    ...order.items.map(
      (i) =>
        `${i.quantity} x ${i.name}${i.variantLabel ? ` (${i.variantLabel})` : ""}: ${formatArs(i.lineCents)}`,
    ),
    `Total: ${formatArs(order.totalCents)}`,
  ].join("\n");
  return { html, text };
}

function layout(
  store: EmailStore,
  title: string,
  bodyHtml: string,
  cta?: { label: string; url: string },
) {
  const button = cta
    ? `<p style="margin:24px 0"><a href="${escapeHtml(cta.url)}" style="background:${BLUE};color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block">${escapeHtml(cta.label)}</a></p>`
    : "";
  return `<!doctype html><html lang="es"><body style="margin:0;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#101828">
<table role="presentation" width="100%" style="background:#f5f7fb;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">
${
  store.logoUrl
    ? `<tr><td style="padding:20px 24px;border-bottom:3px solid ${BLUE}"><img src="${escapeHtml(store.logoUrl)}" width="240" height="33" alt="${escapeHtml(store.name)}" style="display:block;border:0;height:33px;width:240px"></td></tr>`
    : `<tr><td style="background:${BLUE};padding:18px 24px;color:#ffffff;font-size:22px;font-weight:800">${escapeHtml(store.name)}</td></tr>`
}
<tr><td style="padding:24px;font-size:15px;line-height:1.55">
<h1 style="margin:0 0 12px;font-size:20px">${escapeHtml(title)}</h1>
${bodyHtml}${button}
</td></tr>
<tr><td style="padding:16px 24px;background:#f9fafb;color:#667085;font-size:12px">${escapeHtml(store.name)} · ${escapeHtml(store.address)}${
    store.whatsappUrl
      ? ` · <a href="${escapeHtml(store.whatsappUrl)}" style="color:${BLUE}">WhatsApp</a>`
      : ""
  }</td></tr>
</table></td></tr></table></body></html>`;
}

function p(text: string) {
  return `<p style="margin:0 0 12px">${text}</p>`;
}

function paymentInstructions(order: EmailOrder, store: EmailStore) {
  const until = dateFormat.format(new Date(order.reservationExpiresAt));
  if (order.paymentMethod === "bank_transfer") {
    const lines = [
      ["Monto", formatArs(order.totalCents)],
      store.bankAlias ? ["Alias", store.bankAlias] : null,
      store.bankCbu ? ["CBU / CVU", store.bankCbu] : null,
      store.bankHolder ? ["Titular", store.bankHolder] : null,
      store.bankName ? ["Banco", store.bankName] : null,
      ["Referencia", order.number],
    ].filter((l): l is string[] => l !== null);
    return {
      html:
        p("<strong>Para confirmar tu pedido, transferí:</strong>") +
        `<table role="presentation" style="font-size:14px;margin:0 0 12px">${lines
          .map(
            ([k, v]) =>
              `<tr><td style="padding:2px 12px 2px 0;color:#667085">${k}</td><td style="font-family:monospace">${escapeHtml(v!)}</td></tr>`,
          )
          .join("")}</table>` +
        p(
          `Te reservamos los productos hasta el ${until}. Mandanos el comprobante por WhatsApp.`,
        ),
      text: `Para confirmar tu pedido, transferí:\n${lines.map(([k, v]) => `${k}: ${v}`).join("\n")}\nTe reservamos los productos hasta el ${until}. Mandanos el comprobante por WhatsApp.`,
    };
  }
  if (order.paymentMethod === "cash_on_pickup") {
    const text = `Pagás ${formatArs(order.totalCents)} en efectivo al retirar. Te reservamos los productos hasta el ${until}.`;
    return { html: p(escapeHtml(text)), text };
  }
  const text =
    "Si ya pagaste con Mercado Pago, en unos minutos se acredita y te avisamos.";
  return { html: p(text), text };
}

function deliveryText(order: EmailOrder, store: EmailStore) {
  return order.deliveryMethod === "pickup"
    ? `Retirás en ${store.address}${store.pickupHours ? ` (${store.pickupHours})` : ""}.`
    : "Te escribimos por WhatsApp para coordinar el envío con Uber Envíos (se paga aparte, según la tarifa de la app).";
}

export function renderEmail(
  kind: EmailKind,
  order: EmailOrder,
  store: EmailStore,
  links: EmailLinks,
): RenderedEmail {
  const items = itemsBlock(order);
  const hi = `Hola ${order.firstName},`;
  const orderCta = links.order
    ? { label: "Ver mi pedido", url: links.order }
    : undefined;
  const followUp = links.order
    ? `Seguí tu pedido en: ${links.order}`
    : "Podés seguir tu pedido con el enlace del primer correo o desde Mi cuenta.";

  switch (kind) {
    case "order_received": {
      const pay = paymentInstructions(order, store);
      const delivery = deliveryText(order, store);
      return {
        subject: `Recibimos tu pedido ${order.number}`,
        html: layout(
          store,
          `¡Gracias por tu compra!`,
          p(
            `${escapeHtml(hi)} recibimos tu pedido <strong>${order.number}</strong>.`,
          ) +
            items.html +
            "<br>" +
            pay.html +
            p(escapeHtml(delivery)),
          orderCta,
        ),
        text: `${hi} recibimos tu pedido ${order.number}.\n\n${items.text}\n\n${pay.text}\n${delivery}\n\n${followUp}`,
      };
    }
    case "order_confirmed": {
      const delivery = deliveryText(order, store);
      return {
        subject: `Tu pedido ${order.number} está confirmado`,
        html: layout(
          store,
          "¡Pedido confirmado!",
          p(`${escapeHtml(hi)} ya tenemos todo para preparar tu pedido.`) +
            items.html +
            "<br>" +
            p(escapeHtml(delivery)),
        ),
        text: `${hi} confirmamos tu pedido ${order.number}.\n\n${items.text}\n\n${delivery}\n${followUp}`,
      };
    }
    case "ready_for_pickup":
      return {
        subject: `Tu pedido ${order.number} está listo para retirar`,
        html: layout(
          store,
          "¡Listo para retirar!",
          p(
            `${escapeHtml(hi)} tu pedido ya te espera en ${escapeHtml(store.address)}.`,
          ) +
            (store.pickupHours
              ? p(`Horarios: ${escapeHtml(store.pickupHours)}.`)
              : "") +
            (order.paymentMethod === "cash_on_pickup"
              ? p(`Recordá traer ${formatArs(order.totalCents)} en efectivo.`)
              : "") +
            p(`Mencioná el pedido <strong>${order.number}</strong>.`),
        ),
        text: `${hi} tu pedido ${order.number} está listo para retirar en ${store.address}.${store.pickupHours ? ` Horarios: ${store.pickupHours}.` : ""}`,
      };
    case "shipped":
      return {
        subject: `Tu pedido ${order.number} está en camino`,
        html: layout(
          store,
          "¡Está en camino!",
          p(
            `${escapeHtml(hi)} despachamos tu pedido <strong>${order.number}</strong> por Uber Envíos.`,
          ),
        ),
        text: `${hi} despachamos tu pedido ${order.number} por Uber Envíos.`,
      };
    case "order_cancelled":
      return {
        subject: `Pedido ${order.number} cancelado`,
        html: layout(
          store,
          "Pedido cancelado",
          p(
            `${escapeHtml(hi)} el pedido <strong>${order.number}</strong> fue cancelado. Si ya habías pagado, te contactamos para devolverte el dinero.`,
          ),
        ),
        text: `${hi} el pedido ${order.number} fue cancelado. Si ya habías pagado, te contactamos para devolverte el dinero.`,
      };
    case "order_expired":
      return {
        subject: `Venció la reserva del pedido ${order.number}`,
        html: layout(
          store,
          "Venció la reserva",
          p(
            `${escapeHtml(hi)} no recibimos el pago del pedido <strong>${order.number}</strong> a tiempo y liberamos los productos. Si todavía los querés, armá el carrito de nuevo.`,
          ),
        ),
        text: `${hi} no recibimos el pago del pedido ${order.number} a tiempo y liberamos los productos.`,
      };
    case "payment_refunded":
      return {
        subject: `Reembolso del pedido ${order.number}`,
        html: layout(
          store,
          "Reembolso registrado",
          p(
            `${escapeHtml(hi)} registramos la devolución de ${formatArs(order.totalCents)} del pedido <strong>${order.number}</strong>.`,
          ),
        ),
        text: `${hi} registramos la devolución de ${formatArs(order.totalCents)} del pedido ${order.number}.`,
      };
    case "store_new_order": {
      const via =
        order.paymentMethod === "mercadopago"
          ? "Mercado Pago"
          : order.paymentMethod === "bank_transfer"
            ? "Transferencia"
            : "Efectivo al retirar";
      return {
        subject: `Nuevo pedido ${order.number} · ${formatArs(order.totalCents)}`,
        html: layout(
          store,
          `Nuevo pedido ${order.number}`,
          p(
            `${escapeHtml(order.customerName)} · ${escapeHtml(order.customerPhone)} · ${escapeHtml(order.customerEmail)}`,
          ) +
            p(
              `${via} · ${order.deliveryMethod === "pickup" ? "Retiro en el local" : "Envío"}`,
            ) +
            items.html +
            (order.customerNotes
              ? "<br>" + p(`Comentario: ${escapeHtml(order.customerNotes)}`)
              : ""),
          { label: "Abrir en el panel", url: links.admin },
        ),
        text: `Nuevo pedido ${order.number}\n${order.customerName} · ${order.customerPhone} · ${order.customerEmail}\n${via}\n\n${items.text}\n\n${links.admin}`,
      };
    }
  }
}
