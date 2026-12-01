# Esquema de base de datos

Migraciones en `supabase/migrations/` (orden por timestamp). Tests en
`tests/db/commerce.test.sql` (`pnpm test:db`).

## Tablas

| Tabla                  | Propósito                                             | Escritura                           |
| ---------------------- | ----------------------------------------------------- | ----------------------------------- |
| `user_roles`           | Rol admin                                             | Manual (SQL)                        |
| `admin_audit_log`      | Auditoría de acciones admin                           | Funciones · append-only             |
| `profiles`             | Datos del cliente                                     | Trigger de alta + el propio usuario |
| `addresses`            | Direcciones del cliente                               | El propio usuario                   |
| `categories`           | Árbol de categorías                                   | Admin                               |
| `products`             | Producto (nombre, descripción, opciones, publicación) | Admin                               |
| `product_variants`     | SKU, precio, promo, stock                             | Admin (stock solo vía funciones)    |
| `product_images`       | Fotos (opcionalmente por variante)                    | Admin                               |
| `inventory_movements`  | Historial de stock                                    | Funciones · append-only             |
| `store_settings`       | Configuración pública del comercio (1 fila)           | Admin                               |
| `carts`, `cart_items`  | Carrito persistente de usuarios registrados           | El propio usuario                   |
| `orders`               | Pedido con snapshot del cliente                       | Funciones (+ notas del admin)       |
| `order_items`          | Líneas con snapshot de nombre, variante, SKU y precio | Funciones                           |
| `stock_reservations`   | Unidades retenidas por pedido                         | Funciones                           |
| `order_status_history` | Cambios de estado                                     | Trigger · append-only               |
| `payments`             | Operaciones de pago (MP, transferencia, efectivo)     | Funciones                           |
| `payment_events`       | Bandeja de webhooks (deduplicación y reintentos)      | Servidor                            |
| `email_outbox`         | Cola de correos por cambios de pedido                 | Trigger · servidor                  |
| `rate_limit_counters`  | Contadores de límite de pedidos por IP (HMAC)         | Servidor (`rate_limit_hit`)         |

## Stock

```
disponible = stock_on_hand - stock_reserved
```

- **Reservar** (checkout): `stock_reserved += q`. No genera movimiento.
- **Convertir** (pago confirmado): `stock_reserved -= q`, `stock_on_hand -= q`
  y movimiento `online_sale`.
- **Liberar** (vencimiento/cancelación antes de confirmar): `stock_reserved -= q`.
- **Devolver** (cancelación después de confirmar): `stock_on_hand += q` y
  movimiento `order_return`.

Restricciones: `stock_on_hand >= 0`, `stock_reserved >= 0` y
`stock_reserved <= stock_on_hand`. Un ajuste manual nunca puede dejar
`stock_on_hand` por debajo de lo reservado.

## Funciones públicas (RPC)

| Función                             | Quién               | Para qué                                                |
| ----------------------------------- | ------------------- | ------------------------------------------------------- |
| `is_admin()`                        | Cualquiera          | ¿El usuario actual es admin?                            |
| `checkout_create_order(...)`        | Solo `service_role` | Crea pedido + líneas + reservas en una transacción      |
| `payments_apply_mercadopago(...)`   | Solo `service_role` | Aplica un estado de pago **verificado**                 |
| `expire_stale_reservations()`       | Solo `service_role` | Cron de vencimiento de reservas                         |
| `rate_limit_hit(...)`               | Solo `service_role` | Cuenta un pedido por ventana y dice si supera el límite |
| `admin_sales_report(...)`           | Admin               | Reporte de ventas por período                           |
| `admin_record_stock_movement(...)`  | Admin               | Carga inicial, reposición, ajuste, baja, venta en local |
| `admin_save_product(...)`           | Admin               | Crea/edita producto + variantes en una transacción      |
| `admin_delete_product(...)`         | Admin               | Borra un producto sin historial; devuelve sus fotos     |
| `admin_dashboard_summary()`         | Admin               | Métricas del inicio del panel                           |
| `admin_set_stock_count(...)`        | Admin               | Conteo físico: ajusta la diferencia con fila bloqueada  |
| `admin_list_customers(...)`         | Admin               | Clientes agrupados por correo a partir de los pedidos   |
| `admin_import_catalog(...)`         | Admin               | Importación CSV en una transacción (crea/actualiza)     |
| `account_set_default_address(...)`  | Cliente             | Cambia la dirección principal (RLS: solo propias)       |
| `account_claim_guest_orders()`      | Cliente             | Suma pedidos de invitado con el mismo correo verificado |
| `admin_update_order_status(...)`    | Admin               | Avanza o cancela un pedido                              |
| `admin_confirm_manual_payment(...)` | Admin               | Registra transferencia o efectivo                       |
| `admin_mark_payment_refunded(...)`  | Admin               | Registra un reembolso hecho fuera del sistema           |
| `admin_resolve_review(...)`         | Admin               | Cierra una revisión pendiente                           |

Las funciones internas están en el esquema `app_private`, que no se expone
por la API de Supabase.

## Concurrencia

Orden de bloqueo: fila del pedido primero, después las variantes ordenadas
por `id`. Así se evitan deadlocks entre checkouts y webhooks simultáneos.

## Administradores

**Invitación (recomendado, sirve antes de que exista la cuenta).** En el SQL
editor de Supabase:

```sql
insert into app_private.admin_invites (email) values ('correo@ejemplo.com');
```

Cuando esa persona se registra **y confirma el correo** (enlace de
verificación o ingreso con Google), recibe el rol de admin, la invitación se
consume y queda registrado en `admin_audit_log`. Requiere que «Confirm email»
siga activado en Supabase Auth: sin esa verificación, cualquiera podría
registrar el correo invitado antes que su dueño.

**Cuenta ya existente:**

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'correo@ejemplo.com';
```

**Quitar el rol:** `delete from public.user_roles where user_id = '<id>';`
