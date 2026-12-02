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
- [x] Día 5: catálogo (`/catalogo`), categorías (`/categoria/[slug]`), ficha con
      selector de variantes (`/producto/[slug]`), destacados en la home y búsqueda
      sin acentos por nombre, marca, descripción, categoría, variante y SKU.
- [x] Día 6: fotos de productos en `/admin/productos/[id]/fotos`: subida directa
      a Storage (redimensionadas a 1600 px WebP en el navegador, sin EXIF/GPS),
      portada, orden, borrado y texto alternativo. **Pendiente:** prueba de
      subida real con la cuenta admin.
- [x] Día 7: revisión responsive (360/768/1280 px, claro y oscuro: sin
      desborde horizontal; objetivos táctiles chicos agrandados a 40–44 px) y
      pruebas end-to-end con Playwright (32 casos en celular y escritorio).
      Carga de fotos verificada en producción.

## Sprint 2 — Backoffice e inventario (días 8–14)

- [x] Día 8: navegación del panel (barra lateral en escritorio, barra
      deslizable en celular), cierre de sesión.
- [x] Día 9: inicio con métricas reales (ventas, pedidos abiertos,
      transferencias por confirmar, stock bajo, productos sin fotos).
- [x] Día 10: alta, edición y borrado de productos y variantes, con stock
      inicial auditado y registro de cambios de precio.
- [x] Día 11: categorías (crear, editar, ordenar, ocultar, borrar), con
      máximo dos niveles garantizado por la base. Acceso «Administrar tienda»
      visible solo para administradores.
- [x] Día 12: inventario con filtros (stock bajo, sin stock), reposición,
      venta en el local, baja con motivo y conteo físico (la base calcula la
      diferencia con la variante bloqueada); historial de movimientos.
- [x] Día 13: pedidos (vistas Para atender / Por cobrar / Para revisar /
      Todos, búsqueda, detalle con historial, cambio de estado, confirmación
      de transferencia o efectivo, registro de reembolso, notas internas,
      contacto por WhatsApp) y clientes derivados de los pedidos (incluye
      invitados). Se prueba con datos reales cuando exista el checkout.
- [x] Día 14: importación de catálogo por CSV (plantilla propia, vista
      previa con errores por línea, todo o nada, actualiza por SKU, nunca
      borra) y exportación del catálogo actual en el mismo formato.
      Pendiente: adaptar al export de Mercado Shops cuando esté el archivo.

## Sprint 3 — Checkout y pagos (días 15–21)

- [x] Días 15–16: carrito de invitados (cookie httpOnly con variante y
      cantidad) y de usuarios (en la base, con RLS); se unen al iniciar sesión.
- [x] Días 17–19: checkout (datos, entrega, pago), creación del pedido con
      reserva de stock en la base, página del pedido con enlace privado,
      instrucciones de transferencia y efectivo, y Configuración del local en
      el panel.
- [x] Días 20–21 (listo para credenciales): preferencia de Checkout Pro,
      webhook con firma verificada, retorno que consulta a Mercado Pago,
      conciliación programada y vencimiento de reservas con `pg_cron`.
      Falta: cargar credenciales y probar con cuentas de prueba.

## Sprint 4 — Producción (días 22–30)

- [x] Día 23: «Mi cuenta» con historial de pedidos, datos personales y
      libreta de direcciones (la principal completa el envío en el checkout).
      Los pedidos hechos como invitado se suman a la cuenta al iniciar sesión,
      solo si el correo está verificado por Supabase Auth.
- [x] Día 24: reportes de ventas (ingresos, pedidos, ticket promedio, más
      vendidos y medios de pago) por período, con gráfico diario.
- [x] Día 25 (listo para credenciales): correos transaccionales con Resend.
      Los cambios de estado encolan avisos en la base (`email_outbox`); se
      envían después de responder y la conciliación reintenta los fallidos.
      Falta: dominio verificado, `RESEND_API_KEY`, `EMAIL_FROM` y correo de
      contacto en Configuración.
- [x] Día 26: seguridad. Auditoría automática de permisos de la base (falla si
      una migración abre algo sin revisión), intentos de escalada como cliente
      y visitante, chequeo de que toda server action del panel valide la
      sesión, headers de seguridad y límite de pedidos por IP en el checkout.
- [x] Día 27: casos límite. Pruebas de concurrencia reales (compradores
      simultáneos por las últimas unidades, pedidos cruzados sin deadlocks,
      pagos repetidos en paralelo, pago contra vencimiento). Pago duplicado
      en Mercado Pago ahora queda en revisión para reembolso, y reembolsar el
      duplicado no anula el pedido. El checkout se frena si el precio o el
      carrito cambiaron mientras se completaban los datos.
- [x] Día 28: catálogo real importado desde NEX (1003 productos, 200
      subcategorías; duplicados unificados por código más reciente). Listados
      del panel, exportación y sitemap paginados (Supabase corta en 1000 filas).
- [x] Día 29 (sin dominio aún): sitemap, robots, noindex, datos estructurados
      de producto, migas y local; checklist de dominio en `DEPLOYMENT.md` §8.

## Abierto / a confirmar

- Catálogo de demostración cargado en producción (productos `demo-*`, SKU
  `DEMO-*`) con pedidos y movimientos de prueba: `remove_demo_catalog.sql` se
  cancela mientras existan. Decidir cómo limpiar los datos de prueba antes del
  lanzamiento.
- Catálogo real: conversor de NEX listo (`docs/IMPORT_NEXTAR.md`); falta
  importarlo desde el panel.

- GitHub Actions bloqueado por un problema de facturación de la cuenta de
  GitHub: el CI y el workflow de migraciones no corren hasta resolverlo.

- Número de WhatsApp, Instagram, Facebook y correo de contacto.
- Datos de transferencia (alias, CBU, titular, banco).
- Horario de retiro en el local.
- ¿Se excluyen Rapipago/Pago Fácil en Mercado Pago? (recomendado: sí).
- Dominio para los correos (verificado en Resend) y correo de contacto.
- Cobertura de envíos de Uber Envíos (¿solo CABA/AMBA?).
