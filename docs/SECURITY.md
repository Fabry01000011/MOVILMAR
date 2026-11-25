# Seguridad

## Capas de autorización

1. **Proxy (`src/proxy.ts`)**: refresca la sesión y redirige a `/ingresar`
   a visitantes sin sesión en `/admin` y `/mi-cuenta`. Es optimista: no
   decide permisos.
2. **Servidor**: cada layout, server action y route handler del admin
   verifica `is_admin()` con la sesión del usuario antes de operar.
3. **Base de datos**: RLS en todas las tablas, funciones `SECURITY DEFINER`
   con `search_path = ''` que validan `is_admin()` y triggers que bloquean
   cambios directos de stock y estados.

Si una capa falla, las otras siguen protegiendo los datos.

## Claves

| Clave                                  | Dónde                       | Riesgo si se filtra                     |
| -------------------------------------- | --------------------------- | --------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Navegador                   | Bajo: todo pasa por RLS                 |
| `SUPABASE_SECRET_KEY`                  | Solo servidor               | **Crítico**: saltea RLS                 |
| `MERCADOPAGO_ACCESS_TOKEN`             | Solo servidor               | **Crítico**: opera la cuenta            |
| `MERCADOPAGO_WEBHOOK_SECRET`           | Solo servidor               | Alto: permite falsificar notificaciones |
| `CRON_SECRET`                          | Solo servidor + Vercel Cron | Medio                                   |

`src/lib/env.server.ts` importa `server-only`: importarlo desde un Client
Component rompe el build.

## Pedidos de invitados

Cada pedido tiene un token aleatorio de 32 bytes que se envía al comprador.
La base guarda solo su SHA-256. La consulta de un pedido de invitado exige
número de pedido **y** token, y se resuelve en el servidor. Nunca se exponen
pedidos por id o número solamente.

La asociación de pedidos de invitado a una cuenta nueva solo se hace en el
servidor, para correos **verificados** de la cuenta.

## Pendientes antes del lanzamiento

- [ ] Rate limiting en checkout, login y webhook (evitar que alguien
      bloquee stock con pedidos falsos).
- [ ] MFA en la cuenta del administrador.
- [ ] Headers de seguridad (CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`).
- [ ] Revisar textos legales: privacidad (Ley 25.326), botón de arrepentimiento,
      términos y condiciones, política de cambios. _No es asesoramiento legal._
- [ ] Backups y prueba de restauración.
- [ ] Verificar con el asesor de Supabase (Security Advisor) que no queden
      tablas o funciones expuestas.
