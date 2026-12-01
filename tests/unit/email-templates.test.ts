import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  renderEmail,
  type EmailOrder,
  type EmailStore,
} from "@/features/notifications/templates";

const order: EmailOrder = {
  number: "MM-1001",
  firstName: "<script>alert(1)</script>",
  customerName: "Ana Pérez",
  customerEmail: "ana@example.com",
  customerPhone: "1155556666",
  totalCents: 1_500_000,
  paymentMethod: "bank_transfer",
  deliveryMethod: "pickup",
  reservationExpiresAt: "2026-12-02T15:00:00Z",
  items: [
    {
      name: "Funda <b>iPhone</b>",
      variantLabel: "Negro",
      quantity: 1,
      lineCents: 1_500_000,
    },
  ],
  customerNotes: null,
};
const store: EmailStore = {
  name: "Movilmar",
  address: "Álvar Núñez Cabeza de Vaca 162, CABA",
  pickupHours: "Lun a vie 10 a 19",
  whatsappUrl: "https://wa.me/5491155556666",
  bankAlias: "movilmar.ok",
  bankCbu: null,
  bankHolder: "Movilmar SRL",
  bankName: null,
};
const links = {
  order: "https://tienda.test/pedido/x?t=abc",
  account: "https://tienda.test/mi-cuenta",
  admin: "https://tienda.test/admin/pedidos/x",
};

describe("email templates", () => {
  it("escapes buyer and catalog text in HTML", () => {
    const { html } = renderEmail("order_received", order, store, links);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Funda &lt;b&gt;iPhone&lt;/b&gt;");
  });

  it("order received includes transfer data, total and the private link", () => {
    const { subject, html, text } = renderEmail(
      "order_received",
      order,
      store,
      links,
    );
    expect(subject).toBe("Recibimos tu pedido MM-1001");
    expect(text).toContain("Alias: movilmar.ok");
    expect(text).toContain("Referencia: MM-1001");
    expect(html).toContain(links.order);
    expect(text).toMatch(/Total: \$\s?15\.000/);
  });

  it("later emails never invent a private link", () => {
    const { html, text } = renderEmail("order_confirmed", order, store, {
      ...links,
      order: null,
    });
    expect(html).not.toContain("/pedido/");
    expect(text).toContain("enlace del primer correo");
  });

  it("reminds cash buyers to bring the money", () => {
    const { text } = renderEmail(
      "ready_for_pickup",
      { ...order, paymentMethod: "cash_on_pickup" },
      store,
      links,
    );
    expect(text).toContain("listo para retirar");
    const { html } = renderEmail(
      "ready_for_pickup",
      { ...order, paymentMethod: "cash_on_pickup" },
      store,
      links,
    );
    expect(html).toContain("Recordá traer");
  });

  it("store notification links to the panel", () => {
    const { subject, html } = renderEmail(
      "store_new_order",
      order,
      store,
      links,
    );
    expect(subject).toContain("Nuevo pedido MM-1001");
    expect(html).toContain(links.admin);
  });

  it("shows the logo image with the store name as alt text", () => {
    const withLogo = renderEmail(
      "order_confirmed",
      order,
      {
        ...store,
        logoUrl: "https://tienda.test/brand/movilmar-logo-email.png",
      },
      links,
    ).html;
    expect(withLogo).toContain(
      'src="https://tienda.test/brand/movilmar-logo-email.png"',
    );
    expect(withLogo).toContain('alt="Movilmar"');

    const withoutLogo = renderEmail(
      "order_confirmed",
      order,
      store,
      links,
    ).html;
    expect(withoutLogo).not.toContain("<img");
    expect(withoutLogo).toContain(">Movilmar</td>");
  });

  it("escapeHtml covers quotes too", () => {
    expect(escapeHtml(`"x" & 'y'`)).toBe("&quot;x&quot; &amp; &#39;y&#39;");
  });
});
