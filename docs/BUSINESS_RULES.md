# Reglas de negocio — MOVILMAR

Fuente de verdad funcional. Si el código contradice este documento, uno de
los dos está mal: se corrige y se deja registro en `docs/DECISIONS.md`.

## Comercio

- Local: Álvar Núñez Cabeza de Vaca 162, C1163AAD, CABA.
- Moneda: ARS. Importes en centavos enteros.
- Un único administrador. No hay registro público de administradores.
- Stock online **independiente** del sistema del local. Las ventas en el local
  que afecten el stock online se registran a mano como `in_store_sale`.

## Catálogo

- Producto → variantes. Precio, precio promocional, SKU y stock viven en la
  **variante**.
- Hasta 3 dimensiones de opción por producto (ej.: Color, Capacidad, Modelo).
  Los nombres de opción están en el producto; los valores, en la variante.
- Un producto sin opciones tiene una única variante "por defecto".
- No puede haber dos variantes con la misma combinación de opciones.
- El precio promocional, si existe, es menor al precio de lista.
- Los productos nacen **no publicados** (`is_active = false`).
- Guardar un producto **nunca cambia el stock**. Las variantes nuevas pueden
  traer stock inicial, que se registra como movimiento `initial`.
- Quitar una variante del editor la **borra** si nunca tuvo stock ni
  reservas; si tuvo, la **desactiva** para conservar el historial.
- Un producto solo se puede **borrar** si nunca tuvo stock ni ventas. Si no,
  se oculta. Al borrarlo se eliminan también sus fotos de Storage.
- Los cambios de precio quedan en `admin_audit_log` (antes y después).
- Importación CSV: una fila por variante; productos por `url` (o nombre),
  variantes por SKU. Celda vacía = no cambiar. Nunca borra. Todo o nada.
  Un SKU de otro producto es error. El stock importado reemplaza al actual
  y queda como movimiento (`initial` o ajuste por conteo).
- Categorías: dos niveles como máximo (principal y subcategoría); lo
  garantiza un trigger. Borrar una categoría deja sus productos «Sin
  categoría»; no se puede borrar si tiene subcategorías.

## Cuentas

- **Cliente:** compra, ve sus pedidos y guarda sus datos y direcciones.
- **Administrador:** gestiona la tienda desde el panel y **no puede comprar**
  con esa cuenta (la tienda oculta el checkout, el servidor lo rechaza y la
  base también). Para comprar, cerrar sesión y comprar como invitado o con
  una cuenta de cliente. Su «Mi cuenta» muestra solo el acceso al panel y las
  opciones de cuenta.

## Medios de pago

| Medio                       | Entregas permitidas         | Confirmación del pago              | Reserva de stock (default) |
| --------------------------- | --------------------------- | ---------------------------------- | -------------------------- |
| Mercado Pago (Checkout Pro) | Retiro y envío              | Automática, vía webhook verificado | 30 min                     |
| Transferencia bancaria      | Retiro y envío              | Manual, por el admin               | 24 h                       |
| Efectivo                    | **Solo retiro en el local** | Manual, al cobrar                  | 72 h                       |

Las duraciones se configuran en `store_settings`.

## Entregas

- **Retiro en el local**: sin costo.
- **Envío**: se coordina por WhatsApp y se hace con **Uber Envíos**, con la
  tarifa que indique la aplicación. El costo de envío **no se cobra en el
  checkout** ni forma parte del total del pedido (`shipping_ars_cents = 0`).
  El checkout lo informa claramente.

## Ciclo de vida del pedido

```
pending ──► confirmed ──► preparing ──► ready_for_pickup ──► delivered   (retiro)
   │            │              │    └──► shipped ──────────► delivered   (envío)
   │            └──────────────┴──────────► cancelled
   ├──► cancelled
   └──► expired ──► confirmed | cancelled
```

- `pending`: creado con stock reservado, esperando pago (o confirmación del
  admin si es efectivo).
- `confirmed`: el stock se descuenta definitivamente (movimiento `online_sale`).
- `expired`: venció la reserva sin pago; el stock reservado se libera.
- `cancelled`: si estaba confirmado, el stock vuelve (movimiento `order_return`).
- `delivered` y `cancelled` son finales.

### Quién confirma

- **Mercado Pago**: el webhook, cuando el pago verificado está `approved` y
  el monto coincide con el total.
- **Transferencia**: el admin registra el pago (`admin_confirm_manual_payment`)
  y eso confirma el pedido.
- **Efectivo**: el admin puede confirmar el pedido antes de cobrar (para
  prepararlo) y registra el cobro al momento del retiro.
- El admin **no puede** confirmar un pedido de Mercado Pago o transferencia
  sin pago aprobado.

## Casos especiales de pago

| Situación                                            | Resultado                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------- |
| Webhook repetido                                     | Sin efecto (idempotente)                                                  |
| Monto aprobado ≠ total del pedido                    | No se confirma; queda en revisión                                         |
| Pago aprobado con la reserva vencida y hay stock     | Se confirma y se descuenta                                                |
| Pago aprobado con la reserva vencida y **sin** stock | Queda en revisión; el admin reembolsa a mano en Mercado Pago              |
| Pago aprobado sobre pedido cancelado                 | Queda en revisión para reembolso                                          |
| Cliente paga dos veces el mismo pedido               | Stock descontado una vez; pedido en revisión para reembolsar el excedente |
| Reembolso o contracargo informado por Mercado Pago   | Pago `refunded` y pedido en revisión                                      |
| Reembolso del pago duplicado                         | El pedido sigue pagado; no requiere revisión                              |
| Precio o carrito cambian durante el checkout         | No se crea el pedido; se muestra el total nuevo para confirmar            |
| Se agota el stock durante el checkout                | No se crea el pedido ni se reserva nada; se pide revisar el carrito       |
| Varios compradores por las últimas unidades          | Se venden solo las disponibles (probado con compras simultáneas)          |
| Pago rechazado                                       | La reserva se mantiene hasta vencer: el comprador puede reintentar        |

Los reembolsos se ejecutan **manualmente** en Mercado Pago (o por
transferencia) y se registran con `admin_mark_payment_refunded`.

## Fuera del MVP

Facturación electrónica, cálculo de envío online, integración con
logística, sincronización con el sistema del local, cupones, múltiples
administradores.
