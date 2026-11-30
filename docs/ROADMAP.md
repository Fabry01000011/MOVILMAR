# Roadmap (30 días)

Plan detallado en `MOVILMAR_Arquitectura_y_Plan_Tecnico.md`, sección 16.

## Sprint 1 — Infraestructura y catálogo (días 1–7)

- [x] Día 1: repo, Next.js 16 + TS estricto, Tailwind, base shadcn, marca,
      modos claro/oscuro, `CLAUDE.md`, documentación.
- [x] Día 3 (adelantado): modelo relacional, migraciones, RLS, funciones de
      stock/pedidos/pagos y tests SQL. **Pendiente: revisión del comercio/dev.**
- [x] Día 2: GitHub, Vercel (`movilmar-three.vercel.app`, región `gru1`) y
      Supabase propio en São Paulo con migraciones aplicadas y tipos generados.
- [x] Día 4: ingreso con correo, registro, recuperación de contraseña,
      `/mi-cuenta` y gate de admin. Verificado en producción: registro,
      confirmación de correo, creación de perfil y rol admin.
      **Pendiente:** proveedor Google (requiere credenciales de Google Cloud).
- [ ] Día 5: catálogo, categorías, ficha de producto con selector de variantes.
- [ ] Día 6: Storage y carga de fotos.
- [ ] Día 7: responsive, búsqueda/filtros y pruebas.

## Sprint 2 — Backoffice e inventario (días 8–14)

## Sprint 3 — Checkout y pagos (días 15–21)

## Sprint 4 — Producción (días 22–30)

## Abierto / a confirmar

- GitHub Actions bloqueado por un problema de facturación de la cuenta de
  GitHub: el CI y el workflow de migraciones no corren hasta resolverlo.

- Número de WhatsApp, Instagram, Facebook y correo de contacto.
- Datos de transferencia (alias, CBU, titular, banco).
- Horario de retiro en el local.
- ¿Se excluyen Rapipago/Pago Fácil en Mercado Pago? (recomendado: sí).
- Proveedor de correo transaccional (sugerido: Resend).
- Cobertura de envíos de Uber Envíos (¿solo CABA/AMBA?).
