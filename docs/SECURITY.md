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

## Administradores

El rol se otorga solo desde la base (nunca desde la app). Las invitaciones
(`app_private.admin_invites`) se aplican únicamente a correos **confirmados**
por Supabase Auth y son de un solo uso; ver `DATABASE_SCHEMA.md`. No
desactivar «Confirm email» en Supabase mientras haya invitaciones pendientes.

## Consultas «de mi cuenta»

RLS permite al admin leer perfiles, direcciones y pedidos de todos los
clientes (para el panel). Por eso toda consulta de «mis datos» filtra
explícitamente por el usuario de la sesión, sin depender solo de RLS
(`tests/unit/user-scoped-queries.test.ts`). Las escrituras ya eran seguras:
las políticas de modificación son siempre «solo lo propio».

## Pruebas automáticas de permisos

- `tests/db/security.test.sql` compara los permisos reales de la base contra
  listas explícitas: funciones `SECURITY DEFINER`, funciones que puede llamar
  un visitante, tablas que se pueden leer o escribir y columnas editables de
  `orders` y `profiles`. Si una migración abre algo nuevo, el test falla hasta
  que se revise y se agregue a la lista a propósito. Además intenta escalar
  privilegios como cliente y como visitante (rol admin, precios, estados de
  pedido, datos bancarios, pedidos y direcciones ajenas, fotos).
- `tests/unit/server-action-auth.test.ts` exige que cada server action del
  panel empiece con `requireAdmin()` (y las de «Mi cuenta» con
  `requireUser()`). Un archivo `"use server"` nuevo falla hasta clasificarlo.
- `tests/e2e/security.spec.ts` verifica los headers y que el endpoint de
  conciliación rechace llamadas sin `CRON_SECRET`.

## Pedidos de invitados

Cada pedido tiene un token aleatorio de 32 bytes que se envía al comprador.
La base guarda solo su SHA-256. La consulta de un pedido de invitado exige
número de pedido **y** token, y se resuelve en el servidor. Nunca se exponen
pedidos por id o número solamente.

La asociación de pedidos de invitado a una cuenta nueva solo se hace en el
servidor, para correos **verificados** de la cuenta.

## Pendientes antes del lanzamiento

- [x] Límite de pedidos por IP en el checkout: 10 cada 10 minutos y 30 por
      día (`rate_limit_hit`, contador en la base con un HMAC de la IP: nunca
      se guarda la IP). Si el contador falla, el pedido pasa (falla abierta:
      vender es prioridad y el stock sigue protegido por la base).
- [ ] Login y registro: usan los límites propios de Supabase Auth; revisarlos
      en Authentication → Rate Limits antes del lanzamiento. El webhook no
      necesita límite propio: rechaza firmas inválidas antes de consultar nada.
- [ ] MFA en la cuenta del administrador.
- [x] Headers de seguridad: `X-Frame-Options`, CSP `frame-ancestors`/`base-uri`/
      `object-src`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`
      (`next.config.ts`). Sin CSP de scripts: exige nonce por request y
      obligaría a renderizar todo dinámico. HSTS lo agrega Vercel en sus
      dominios; revisarlo al conectar el dominio propio.
- [ ] Revisar textos legales: privacidad (Ley 25.326), botón de arrepentimiento,
      términos y condiciones, política de cambios. _No es asesoramiento legal._
- [ ] Backups y prueba de restauración.
- [ ] Verificar con el asesor de Supabase (Security Advisor) que no queden
      tablas o funciones expuestas.
