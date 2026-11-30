# Movilmar — tienda online

E-commerce de Movilmar (CABA): tienda pública + panel administrativo.

**Stack:** Next.js 16 · TypeScript · Tailwind CSS 4 · shadcn/ui · Supabase
(Postgres, Auth, Storage) · Mercado Pago Checkout Pro · Vercel.

## Requisitos

- Node.js 22+
- pnpm 10+
- Proyecto de Supabase
- PostgreSQL 15+ local (opcional, para `pnpm test:db`)

## Puesta en marcha

```bash
pnpm install
cp .env.example .env.local      # completar valores
pnpm supabase link --project-ref <ref>
pnpm supabase db push           # aplica supabase/migrations
pnpm db:types                   # genera src/types/database.ts
pnpm dev
```

Crear el primer administrador: ver `docs/DATABASE_SCHEMA.md`.

## Calidad

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm test:db && pnpm build
```

Pruebas end-to-end (Playwright, celular y escritorio). Solo leen datos:
ninguna escribe en la base.

```bash
pnpm exec playwright install chromium        # una vez
pnpm test:e2e --grep-invert @data             # contra el build local, sin base
E2E_BASE_URL=https://movilmar-three.vercel.app pnpm test:e2e   # todo, contra un deploy
```

Las pruebas `@data` necesitan un proyecto Supabase con al menos un producto
activo. Si el catálogo está vacío, se saltean en vez de fallar.

## Documentación

| Documento                 | Contenido                                       |
| ------------------------- | ----------------------------------------------- |
| `CLAUDE.md`               | Reglas para agentes de desarrollo               |
| `docs/BUSINESS_RULES.md`  | Reglas de negocio (fuente de verdad)            |
| `docs/DATABASE_SCHEMA.md` | Tablas, stock, funciones y RLS                  |
| `docs/PAYMENT_FLOW.md`    | Mercado Pago, transferencia y efectivo          |
| `docs/SECURITY.md`        | Modelo de seguridad y pendientes                |
| `docs/DECISIONS.md`       | Decisiones y cambios respecto del plan original |
| `docs/BRAND.md`           | Identidad visual                                |
| `docs/DEPLOYMENT.md`      | Vercel, Supabase, migraciones y Auth            |
| `docs/ROADMAP.md`         | Avance del plan de 30 días                      |
