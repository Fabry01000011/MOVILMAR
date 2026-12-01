# Flujo de pagos

## Mercado Pago (Checkout Pro) — Sprint 3

1. El cliente confirma el checkout. El navegador envía **solo** datos de
   contacto, medio de pago y entrega. Los productos salen del carrito guardado
   en el servidor (cookie httpOnly o tabla `cart_items`), nunca del formulario.
2. La server action valida con Zod, obtiene `user_id` de la sesión verificada
   (`getClaims`) y genera un token de acceso aleatorio (se guarda su SHA-256).
3. `checkout_create_order` calcula el total con precios de la base, crea el
   pedido y reserva stock en una única transacción.
4. El servidor crea la preferencia de Checkout Pro con:
   - `external_reference` = id del pedido
   - `notification_url` = `/api/webhooks/mercadopago`
   - vencimiento de la preferencia = `reservation_expires_at`
   - exclusión de medios en efectivo diferidos (Rapipago, Pago Fácil),
     cuya acreditación tarda más que la reserva _(a confirmar con el comercio)_
   - `back_urls`/`notification_url` solo con HTTPS (en desarrollo local se omiten)
   - `X-Idempotency-Key` por pedido y vencimiento
     Si Mercado Pago no responde, el pedido queda reservado y la página del pedido
     ofrece «Pagar con Mercado Pago» mientras dure la reserva.
5. El cliente paga en Mercado Pago y vuelve a `/checkout/resultado`. Los
   parámetros que agrega Mercado Pago se **ignoran**: el servidor consulta los
   pagos del pedido a la API, aplica lo verificado y muestra el pedido. El token
   de acceso nunca viaja a Mercado Pago (se guarda en una cookie httpOnly).
6. Mercado Pago llama al webhook:
   1. Validar la firma `x-signature` con `MERCADOPAGO_WEBHOOK_SECRET`.
   2. Guardar el evento en `payment_events` (clave única → duplicados descartados).
   3. Consultar el pago a la API de Mercado Pago con el access token.
   4. Aplicar el estado verificado con `payments_apply_mercadopago`.
   5. Marcar el evento como procesado; ante error, guardar `last_error` y
      responder 5xx para que Mercado Pago reintente.
7. Tareas programadas (ver `DEPLOYMENT.md` § 6):
   - `pg_cron` cada 5 minutos: `expire_stale_reservations()`.
   - Vercel Schedules cada 15 minutos (`/api/cron/reconcile`, protegido con
     `CRON_SECRET`): vencimiento, reintento de `payment_events` sin procesar
     (hasta 10 intentos) y consulta a Mercado Pago de los pedidos pendientes
     de las últimas 48 h.

## Transferencia bancaria

1. Checkout igual al anterior, con `payment_method = 'bank_transfer'`.
2. La página de confirmación muestra alias/CBU/titular (de `store_settings`),
   el número de pedido y el plazo de la reserva.
3. El cliente envía el comprobante por WhatsApp.
4. El admin verifica la acreditación en el banco y ejecuta
   `admin_confirm_manual_payment`, que registra el pago y confirma el pedido.
5. Si vence el plazo sin pago, el cron expira el pedido y libera el stock.

## Efectivo (solo retiro)

1. Checkout con `payment_method = 'cash_on_pickup'` y `delivery_method = 'pickup'`.
2. El admin confirma el pedido para prepararlo (descuenta el stock).
3. Al retirar, el admin registra el cobro y marca el pedido como entregado.
4. Si el cliente no retira, el admin cancela y el stock vuelve.
