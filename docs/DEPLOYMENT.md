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
