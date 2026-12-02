# MOVILMAR — guía para agentes de desarrollo

@AGENTS.md

E-commerce de un comercio físico de CABA (Álvar Núñez Cabeza de Vaca 162).
Monolito modular: Next.js 16 (App Router, Cache Components) + TypeScript
estricto + Supabase (Postgres, Auth, Storage) + Mercado Pago Checkout Pro.

Leé `docs/BUSINESS_RULES.md` y `docs/DATABASE_SCHEMA.md` antes de tocar
pedidos, pagos o stock.

## Comandos

| Comando          | Qué hace                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| `pnpm dev`       | Servidor de desarrollo                                                                           |
| `pnpm typecheck` | `next typegen` + `tsc --noEmit`                                                                  |
| `pnpm lint`      | ESLint                                                                                           |
| `pnpm test`      | Vitest (unit/integration)                                                                        |
| `pnpm test:db`   | Aplica migraciones en un Postgres descartable y corre `tests/db/*.test.sql` y `*.concurrency.sh` |
| `pnpm build`     | Build de producción                                                                              |
| `pnpm db:types`  | Regenera `src/types/database.ts` desde el proyecto Supabase vinculado                            |

Una funcionalidad no está terminada hasta que `typecheck`, `lint`, `test`,
`test:db` (si tocó SQL) y `build` pasan.

## Reglas no negociables

1. **Precios, totales y stock se calculan en la base de datos**, nunca con
   valores enviados por el navegador. El cliente manda solo `variant_id` y
   cantidad.
2. **El stock solo cambia mediante funciones SQL** (`admin_record_stock_movement`,
   `checkout_create_order`, `payments_apply_mercadopago`, ...). Un trigger
   bloquea `UPDATE` directo de `stock_on_hand`/`stock_reserved`.
3. **Los estados de pedido y pago solo cambian mediante funciones SQL**, que
   validan transiciones y registran historial. Un trigger bloquea el resto.
4. **Dinero en centavos enteros (`bigint`)**. Usá `src/lib/money.ts` para
   formatear y parsear. Nunca `float` para importes.
5. **RLS en todas las tablas**. La protección de rutas en Next (`src/proxy.ts`)
   es solo una redirección optimista; la autorización real está en servidor
   y en la base.
6. **El panel admin usa la sesión del admin** (`createSupabaseServerClient`),
   no la clave secreta. La clave secreta (`createSupabaseSecretClient`) es solo
   para checkout, webhooks, cron y consulta de pedidos de invitados.
7. **Nunca confiar en la URL de retorno de Mercado Pago ni en el cuerpo del
   webhook**: consultar el pago a la API de Mercado Pago y aplicar el estado
   verificado con `payments_apply_mercadopago`.
8. **Migraciones**: nuevas migraciones con timestamp en `supabase/migrations/`.
   Nunca editar una migración ya aplicada en un entorno compartido. Nunca
   migraciones destructivas sin autorización explícita.
9. **Secretos** solo en variables de entorno de servidor (`src/lib/env.server.ts`
   importa `server-only`). Nada de claves en el código ni en `NEXT_PUBLIC_*`.
10. **No simular integraciones**: si falta una credencial, se informa; no se
    inventan respuestas de Mercado Pago ni de Supabase.

## Estructura

```
src/
  app/(store)/     Tienda pública
  app/admin/       Backoffice (protegido en servidor)
  app/api/         Route Handlers (webhooks, cron)
  features/<mod>/  Lógica por módulo: catalog, inventory, cart, checkout,
                   orders, payments, customers, analytics
  lib/             Infraestructura compartida (supabase, env, money)
  components/      UI compartida (ui/ = shadcn)
supabase/migrations/  Esquema versionado
tests/unit|integration|e2e|db
docs/              Fuente de verdad funcional y técnica
```

Lógica de negocio en `src/features/*` (server actions + servicios), no en
componentes de UI.

## Convenciones

- Validación de entrada con Zod en el borde (server actions / route handlers).
- Supabase corta cada respuesta en 1000 filas **sin error**. Todo listado que
  pueda superarlas (productos, variantes, exportaciones, sitemap) usa
  `fetchAllRows` (`src/lib/supabase/fetch-all.ts`) o pagina con `range`.
- Commits enfocados: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`.
- UI en español rioplatense (voseo). Código, identificadores y comentarios en
  inglés.
- Componentes shadcn en `src/components/ui`. El registro de shadcn puede no
  estar accesible en todos los entornos: en ese caso se copia el componente
  manualmente siguiendo el estilo `new-york`.
