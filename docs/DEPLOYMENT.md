# Despliegue

Proyecto Vercel: `movilmar` (equipo `fabry01000011s-projects`), conectado a
`Fabry01000011/MOVILMAR`. Cada push a `main` despliega a producción en
https://movilmar-three.vercel.app. Las funciones corren en São Paulo (`gru1`,
ver `vercel.json`), junto a la base de datos.

## 1. Base de datos

Proyecto Supabase **`movilmar`** (ref `lxkikinzcttojqsoebtb`), región
**São Paulo (`sa-east-1`)**, en la organización administrada por Vercel.
Es exclusivo de MOVILMAR: nunca compartir base con otros proyectos.

> 30/11/2026: el proyecto de Vercel se conectó por error a la base de
> agro-cord-s (`supabase-claret-lantern`) y se aplicaron ahí las
> migraciones. Se limpiaron por completo (agro-cord-s no tenía datos) y
> se creó esta base propia.

Variables que necesita el proyecto de Vercel `movilmar`:
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y
`SUPABASE_SECRET_KEY`. `NEXT_PUBLIC_SITE_URL` es opcional: si falta, se
usa el dominio de producción de Vercel.

## 2. Migraciones

**Opción A: workflow de GitHub** (requiere GitHub Actions habilitado)

1. GitHub → Settings → Environments → crear `production`.
2. Agregar el secreto `SUPABASE_DB_URL`. Usar la cadena **Session pooler**
   (Supabase → Connect). Los runners de GitHub no tienen IPv6, así que la
   conexión directa no funciona.
3. Actions → _Database migrations_ → Run workflow: primero sin marcar
   _apply_ (dry run), después marcado.

**Opción B: SQL Editor**

Pegar `movilmar_migraciones_iniciales.sql` (las migraciones concatenadas)
en Supabase → SQL Editor y ejecutarlo una vez. Si después se pasa a la
opción A, marcar esas migraciones como aplicadas para que no se repitan:

```bash
supabase migration repair --db-url "$SUPABASE_DB_URL" --status applied \
  20261125000100 20261125000200 20261125000300 20261125000400 \
  20261125000500 20261125000600 20261125000700 20261125000800
```

## 3. Autenticación (Supabase → Authentication)

- **URL Configuration**
  - Site URL: `https://movilmar-three.vercel.app` (o el dominio definitivo)
  - Redirect URLs: `https://movilmar-three.vercel.app/auth/callback**`,
    `http://localhost:3000/auth/callback**`
- **Sign In / Providers → Email**: confirmación de correo activada;
  contraseña de al menos 8 caracteres.
- **Sign In / Providers → Google**: Client ID y Client Secret de un cliente
  OAuth "Aplicación web" de Google Cloud, con este URI de redirección
  autorizado: `https://<project-ref>.supabase.co/auth/v1/callback`.

## 4. Administradores

Administrador actual: la cuenta del desarrollador (asignado el 30/11/2026).
Para agregar o cambiar el administrador:

Registrarse en `/registro` con el correo del administrador, confirmar el
correo y en el SQL Editor:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = '<correo-del-admin>';
```

Verificar entrando a `/admin`.

## 5. Mercado Pago (cuando estén las credenciales)

Sin estas variables la tienda funciona igual: Mercado Pago simplemente no
aparece como medio de pago (Configuración en el panel lo indica). Nada se
simula.

1. En <https://www.mercadopago.com.ar/developers/panel> creá una aplicación
   de tipo **Checkout Pro** con la cuenta del comercio.
2. **Credenciales de producción → Access Token** (empieza con `APP_USR-`).
   Para probar sin dinero real usá las credenciales de **prueba** y cuentas
   de prueba de comprador.
3. **Webhooks → Configurar notificaciones**:
   - URL de producción: `https://<dominio>/api/webhooks/mercadopago`
   - Evento: **Pagos**.
   - Guardá y copiá la **clave secreta** que muestra el panel.
4. En Vercel → Project → Settings → Environment Variables (entorno
   **Production**), cargá a mano (nunca por chat ni en el repositorio):
   - `MERCADOPAGO_ACCESS_TOKEN` = Access Token.
   - `MERCADOPAGO_WEBHOOK_SECRET` = clave secreta del webhook.
   - `CRON_SECRET` = una cadena aleatoria de 32 caracteres o más (por
     ejemplo, la salida de `openssl rand -hex 32`).
5. Redeploy de producción (las variables se leen al desplegar).
6. Verificá en el panel → Configuración: «Credenciales cargadas».
7. Prueba punta a punta con credenciales de prueba: compra → pago aprobado
   → el pedido pasa a «Confirmado» y el stock se descuenta.

Una variable mal pegada no tira el sitio: se ignora, queda un aviso en los
logs de Vercel (`[env] … ignored`) y esa función sigue apagada.

## 6. Tareas automáticas

| Tarea                       | Dónde                            | Frecuencia | Qué hace                                                                                                                                                |
| --------------------------- | -------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `expire-stale-reservations` | Supabase `pg_cron`               | 5 min      | Vence pedidos sin pagar y libera su stock. No necesita secretos.                                                                                        |
| `reconcile-payments`        | Vercel Schedules (`vercel.json`) | 15 min     | Repite el vencimiento, reintenta webhooks fallidos, consulta a Mercado Pago los pedidos pendientes y reintenta correos en cola. Requiere `CRON_SECRET`. |

`/api/cron/reconcile` es una ruta pública protegida por `CRON_SECRET`
(comparación en tiempo constante). Se eligió un destino `path` y no
`function` porque `handleSchedule` no autentica y en Next.js la ruta
seguiría siendo alcanzable desde internet.

## 7. Correos transaccionales (Resend)

Mientras no estén `RESEND_API_KEY` y `EMAIL_FROM`, la tienda funciona igual y
no envía correos. Los avisos quedan registrados en la tabla `email_outbox`;
solo se envían los de las últimas 24 h (los más viejos ya no sirven y no se
mandan) y cada uno se reintenta hasta 5 veces.

1. Crear cuenta en [Resend](https://resend.com) y verificar el dominio de la
   tienda (registros DNS SPF/DKIM que indica Resend).
2. Crear una API key con permiso solo de envío.
3. En Vercel → Settings → Environment Variables (Production):
   `RESEND_API_KEY` y `EMAIL_FROM` (p. ej. `MOVILMAR <pedidos@dominio>`).
4. En el panel → Configuración, cargar el **correo de contacto**: ahí llega el
   aviso de pedido nuevo y es la dirección de respuesta de los correos.
5. Redeploy y hacer un pedido de prueba.

| Correo                         | Cuándo                                                        | A quién   |
| ------------------------------ | ------------------------------------------------------------- | --------- |
| Pedido recibido                | Al crear el pedido (incluye el enlace privado al pedido)      | Comprador |
| Pedido nuevo                   | Al crear el pedido                                            | Comercio  |
| Pago confirmado                | El pedido pasa a «confirmado»                                 | Comprador |
| Listo para retirar / Enviado   | Cambio de estado desde el panel                               | Comprador |
| Cancelado / Vencido / Devuelto | Cancelación, vencimiento de la reserva o reembolso registrado | Comprador |

## 8. Dominio propio (checklist)

Cambiar de `movilmar-three.vercel.app` al dominio definitivo toca varios
servicios. Hacerlo en este orden, el mismo día:

1. **Vercel → Settings → Domains**: agregar `dominio.com.ar` y `www`; cargar
   en el registrador (NIC Argentina u otro) los DNS que indique Vercel.
   Redirigir `www` al dominio principal (o al revés), nunca servir los dos.
2. **Vercel → Environment Variables**: `NEXT_PUBLIC_SITE_URL=https://dominio.com.ar`
   (sin barra final) y redeploy. De ahí salen las URL canónicas, el sitemap,
   los enlaces de los correos y las URL de retorno de Mercado Pago.
3. **Supabase → Authentication → URL Configuration**: Site URL con el dominio
   nuevo y agregarlo a Redirect URLs (`https://dominio.com.ar/**`). Sin esto
   fallan la confirmación de correo, la recuperación de contraseña y Google.
4. **Google Cloud (si hay ingreso con Google)**: agregar el dominio a los
   orígenes autorizados de la credencial OAuth.
5. **Mercado Pago → Webhooks**: URL `https://dominio.com.ar/api/webhooks/mercadopago`.
6. **Resend**: verificar el dominio (SPF/DKIM) y usar
   `EMAIL_FROM="MOVILMAR <pedidos@dominio.com.ar>"`.
7. **Google Search Console**: agregar la propiedad de dominio (verificación por
   DNS), enviar `https://dominio.com.ar/sitemap.xml` y pedir indexación de la
   portada. Opcional: perfil de empresa en Google (Maps) con la misma
   dirección y teléfono que la tienda.
8. Verificar: ingreso y registro, un pedido de prueba, `robots.txt` y
   `sitemap.xml` con el dominio nuevo.

## 9. SEO incorporado

- `sitemap.xml` (portada, catálogo, categorías y productos publicados; se
  arma por pedido con datos en caché de pocas horas) y `robots.txt`
  (excluye panel, API, carrito, checkout, cuenta, pedidos e ingreso).
- Páginas privadas con `noindex`. URL canónicas en catálogo, categorías y
  productos.
- Producto: datos estructurados `Product` (precio en ARS, stock, estado
  nuevo/usado, marca, SKU) y `BreadcrumbList` (categoría › subcategoría);
  descripción para buscadores armada con nombre, marca, categoría y
  disponibilidad cuando el producto no tiene descripción propia.
- Portada: datos estructurados `Store` (dirección, teléfono, redes).
- Imagen para compartir en redes con el logo.

Lo que más suma de acá en adelante depende del contenido: **fotos** y
**descripciones** propias en los productos más vendidos.
