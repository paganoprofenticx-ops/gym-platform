# Cómo levantar el proyecto en local

## Requisitos

- **Node.js 22+** y npm (verificado con Node v24.18.0 / npm 11.16.0)
- **Supabase**: para la Opción A no hace falta Docker; para la Opción B sí (Supabase CLI + Docker Desktop). Migraciones actuales: `0001`–`0013`.

## Opción A — Usar el Supabase remoto (recomendada, sin Docker)

El proyecto ya tiene `.env.local` apuntando al proyecto remoto de Supabase con las migraciones `0001`–`0013` aplicadas, el gimnasio `KINETIC` (`kinetic`) y el super administrador `matias.pagano07@gmail.com` ya creados (sin datos de negocio de prueba).

```powershell
cd C:\Users\matia\.gemini\antigravity-ide\scratch\gym-platform
npm install
npm run dev
```

Abrir **http://localhost:3000**. El proxy redirige `/` a `/login` si no hay sesión, o a `/panel`, `/mi`, etc. según el rol.

> Repositorio: `https://github.com/paganoprofenticx-ops/gym-platform.git` (rama `main`).
> Si clonaste el repo en otra máquina: copiá `.env.example` a `.env.local` y completá `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (solo servidor), `SUPABASE_DB_URL` y `NEXT_PUBLIC_APP_URL=http://localhost:3000`. Nunca subas `.env.local` a Git (ya está en `.gitignore`).

### Crear el primer gimnasio y administrador

El registro público está desactivado; no hay usuarios precargados. Ejecutá una sola vez:

```powershell
$env:BOOTSTRAP_ADMIN_PASSWORD = "ContraseñaSeguraNoCompartida"
node scripts/bootstrap-admin.mjs --gym "KINETIC" --slug "kinetic" --name "Tu Nombre" --email "admin@tu-gimnasio.com"
```

Luego iniciá sesión en `/login` con ese correo y contraseña. Desde **Usuarios** podés invitar entrenadores y alumnos (reciben un correo para definir su contraseña) y desde **Alumnos** / **Entrenadores** los vinculás a sus fichas.

Para crear un **super administrador** (acceso a `/gimnasios`, cambio de gimnasio activo y gestión de super-admins):

```powershell
$env:BOOTSTRAP_ADMIN_PASSWORD = "ContraseñaSeguraNoCompartida"
node scripts/bootstrap-admin.mjs --name "Tu Nombre" --email "super@tu-gimnasio.com" --super
```

### Asignar el dueño/admin de un gimnasio desde la UI

Como super administrador, entrá a **Gimnasios** (`/gimnasios`) y tocá **Asignar dueño** en el gym correspondiente: se crea la cuenta con contraseña directa (no requiere SMTP) y queda como `admin` aislado por RLS en ese gimnasio. Desde ahí puede invitar entrenadores y alumnos en **Usuarios** y administrar su tenant. Si preferís por consola, `bootstrap-admin.mjs` sin `--super` crea el primer gimnasio + admin, pero se niega si ya existe un gimnasio.

## Opción B — Supabase 100% local con Docker

1. Instalá Docker Desktop y la [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).
2. Iniciá los servicios y aplicá todas las migraciones:
   ```powershell
   supabase start
   supabase db reset
   ```
   `supabase db reset` ejecuta `supabase/migrations/*.sql` en orden (`0001`–`0013`).
3. Copiá la URL y las keys locales que muestra `supabase status` a `.env.local`:
   - `API URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon key` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role key` → `SUPABASE_SERVICE_ROLE_KEY`
   - DB local (`postgresql://postgres:postgres@127.0.0.1:54322/postgres`) → `SUPABASE_DB_URL`
4. Ejecutá el bootstrap del primer administrador (paso anterior) y luego:
   ```powershell
   npm install
   npm run dev
   ```

## Comandos de verificación y mantenimiento

```powershell
npm run typecheck   # TypeScript estricto
npm run lint        # ESLint
npm test            # Vitest
npm run build       # Build de producción
npm run start       # Servir el build de producción (http://localhost:3000)
npm run db:verify   # Verifica esquema/RLS/funciones/grants contra SUPABASE_DB_URL
node scripts/smoke-stage3.mjs  # Smoke real de RLS/CRUD/rutinas/auditoría (crea y borra datos efímeros)
$env:SMOKE_SUPER_EMAIL = "matias.pagano07@gmail.com"; $env:SMOKE_SUPER_PASSWORD = "..."
node scripts/smoke-super-admin.mjs  # Smoke del rol super_admin
node scripts/smoke-gym-owner.mjs    # Smoke end-to-end del alta del dueño (requiere npm run dev)
```

### Aplicar una migración nueva al Supabase remoto (sin Docker)

```powershell
powershell -ExecutionPolicy Bypass -File scripts/apply-migration.ps1 -MigrationFile supabase/migrations/0013_nombre.sql
```

El script divide el SQL en sentencias individuales (respetando bloques `$$ ... $$`) porque `supabase db query --file` solo ejecuta una sentencia preparada.

### Generar tipos oficiales de Supabase

```powershell
npm run db:types
```

Requiere Docker/Podman (pg-meta) para `--local`. Mientras no esté disponible, se mantiene `src/types/database.ts` tipado a mano en sincronía con las migraciones.

## Solución de problemas

- **Puerto 3000 ocupado:** `npm run dev -- -p 3001` (actualizá `NEXT_PUBLIC_APP_URL` si usás redirects de Auth).
- **Error `fetch failed` / no conecta a Supabase:** verificá `NEXT_PUBLIC_SUPABASE_URL` en `.env.local` y que el proyecto remoto esté activo.
- **`permission denied for table ...` con Service Role:** verificá que la migración `0010_service_role_grants.sql` esté aplicada (`npm run db:verify`).
- **No podés ingresar tras clonar:** corré `scripts/bootstrap-admin.mjs`; el signup público está desactivado a propósito.
