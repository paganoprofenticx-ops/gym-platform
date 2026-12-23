# KINETIC · Plataforma de gestión integral para gimnasios

SaaS multi-tenant **Mobile First / PWA** construido con Next.js (App Router), TypeScript estricto, Tailwind CSS, shadcn/ui y Supabase (PostgreSQL + Auth + Storage + RLS).

## Estado del proyecto

| Etapa | Estado |
|---|---|
| 1. Arquitectura y planificación | ✅ Aprobada |
| 2. Infraestructura | ✅ Implementada y verificada contra Supabase remoto |
| 3. Panel administrativo + super_admin | ✅ Implementada y verificada contra Supabase remoto |
| 4. Aplicación del alumno (offline-first) | ✅ Implementada y verificada contra Supabase remoto |
| 5. Membresías y pagos | ⏳ Pendiente |
| 6. PWA y offline | ⏳ Pendiente |
| 7. QA y optimización | ⏳ Pendiente |

## Requisitos

- Node.js 22+ y npm
- Supabase CLI (para desarrollo local con Docker) o un proyecto Supabase remoto
- Docker (solo para `supabase start` / generación de tipos)

## Puesta en marcha

1. Copiar variables de entorno y completar con valores reales:
   ```bash
   cp .env.example .env.local
   ```
2. Aplicar migraciones (`0001`–`0014`):
   ```bash
   # Local (requiere Docker)
   supabase start
   supabase db reset
   # O contra proyecto remoto (sin Docker, usa SUPABASE_DB_URL de .env.local)
   powershell -ExecutionPolicy Bypass -File scripts/apply-migration.ps1 -MigrationFile supabase/migrations/0001_schema.sql
   ```
   Para aplicar todas las migraciones en orden contra el remoto:
   ```powershell
   Get-ChildItem supabase/migrations/*.sql | Sort-Object Name | ForEach-Object {
     powershell -ExecutionPolicy Bypass -File scripts/apply-migration.ps1 -MigrationFile $_.FullName
   }
   ```
3. Regenerar tipos una vez aplicadas las migraciones:
   ```bash
   npm run db:types
   ```
   Hasta entonces se usa `src/types/database.ts`, tipado a mano en correspondencia con `supabase/migrations/`.
4. Instalar dependencias y arrancar:
   ```bash
   npm install
   npm run dev
   ```

## Cuenta inicial (bootstrap)

El alta pública está **desactivada** (`enable_signup = false`). Solo un administrador puede crear usuarios con `inviteUserAction` (Service Role en servidor, envía invitación por correo y asigna `role` + `gym_id` en `user_metadata`); el trigger `handle_new_auth_user` crea `profiles`, `gym_members` y `user_active_gym`.

Para crear el primer gimnasio y su administrador sin habilitar auto-registro:

```powershell
$env:BOOTSTRAP_ADMIN_PASSWORD = "ContraseñaSeguraNoCompartida"
node scripts/bootstrap-admin.mjs --gym "KINETIC" --slug "kinetic" --name "Tu Nombre" --email "admin@tu-gimnasio.com"
```

Para crear/elevar a un **super administrador** de plataforma (gestionar gimnasios, cambiar de gimnasio activo, asignar super-admins):

```powershell
$env:BOOTSTRAP_ADMIN_PASSWORD = "ContraseñaSeguraNoCompartida"
node scripts/bootstrap-admin.mjs --name "Tu Nombre" --email "super@tu-gimnasio.com" --super
```

Sin `--super` el script se niega a ejecutarse si ya existe un gimnasio. Luego ingresá en `/login` y usá **Usuarios** para invitar entrenadores y alumnos, y vinculalos a sus fichas desde **Alumnos** / **Entrenadores**. El super administrador cuenta además con **Gimnasios** (`/gimnasios`).

### Asignar el administrador (dueño) de cada gimnasio

Ingresá como super administrador → **Gimnasios** → **Asignar dueño** en el gimnasio correspondiente. Completás nombre, correo y contraseña y la cuenta queda activa de inmediato (**sin depender de SMTP**): ese usuario entra con rol `admin` acotado por RLS a su gimnasio y ya puede usar **Usuarios** para invitar entrenadores y alumnos, y gestionar alumnos, rutinas y pagos de su tenant.

Si el correo ya tenía una invitación pendiente como `admin` de ese mismo gimnasio, el formulario habilita su contraseña; si pertenece a otra cuenta, te pide usar **Usuarios** para cambiar el rol en lugar de sobrescribirla.

## Módulos del panel (Etapa 3)

| Ruta | Permiso | Funcionalidad |
|---|---|---|
| `/panel` | `dashboard:view` | Métricas reales, gráfico Recharts de ingresos (ARS), accesos rápidos |
| `/alumnos`, `/alumnos/[id]` | `students:read:all` / `:assigned` | CRUD, búsqueda/paginación, ficha con membresías, pagos, rutinas y mediciones |
| `/entrenadores` | `dashboard:view` (escritura admin) | CRUD y vínculo con usuario de la app |
| `/ejercicios` | `dashboard:view` (escritura admin) | CRUD de ejercicios y categorías propias |
| `/rutinas`, `/rutinas/nueva`, `/rutinas/[id]` | `routines:write:all` / `:assigned` | Editor visual, borradores, publicación, versionado, notificación al alumno |
| `/usuarios` | `users:invite` | Invitaciones, cambio de rol/estado, protección del último admin |
| `/auditoria` | `audit:read` | Registro append-only paginado y filtrable |
| `/gimnasios` | `gyms:manage` (solo super_admin) | Alta/edición/baja de gimnasios, asignación del admin dueño y cambio de gimnasio activo |

## Módulo del alumno (Etapa 4)

`/mi` ofrece tres pestañas (**Entrenar**, **Progreso**, **Avisos**) con rutina publicada, registro de series/reps/carga/RPE, historial de sesiones y volumen, mediciones corporales y notificaciones.

El registro de entrenamientos es **offline-first**: los cambios se guardan en IndexedDB (`idb`, stores `pending_workouts` y `snapshot`) con UUID deterministas para `workout_exercises.id` y `workout_sets.client_id`. La sincronización (`syncWorkoutAction`) es idempotente por `(gym_id, client_uuid)` y reintenta sin duplicar sesiones, ejercicios ni series. Auto-sync drena sesiones `completed` al recuperar conexión; el botón **Sincronizar** incluye también las `in_progress`. El caché local de `/mi` se activa sin conexión.

La migración `0014_fix_workout_sessions_rls.sql` corrige la política `sessions_read` para evaluar columnas de la fila en lugar de una función `STABLE` que consulta la misma tabla; sin este cambio, el upsert `INSERT ... ON CONFLICT DO UPDATE` fallaba con `42501`.

## Comandos de verificación

```bash
npm run typecheck   # TypeScript modo estricto
npm run lint        # ESLint (sin reglas desactivadas)
npm test            # Tests unitarios (Vitest)
npm run build       # Build de producción
npm run db:verify   # Esquema, RLS, funciones, buckets y grants contra Supabase
node scripts/smoke-stage3.mjs  # Smoke real de RLS/CRUD/publicación (datos efímeros)
$env:SMOKE_SUPER_EMAIL = "..."; $env:SMOKE_SUPER_PASSWORD = "..."
node scripts/smoke-super-admin.mjs  # Smoke real del rol super_admin (datos efímeros)
node scripts/smoke-gym-owner.mjs   # Smoke end-to-end del alta del dueño/admin de un gym (requiere dev server)
node scripts/smoke-stage4.mjs      # Smoke real de /mi + sync offline idempotente (requiere dev server)
```

Estado actual: `typecheck`, `lint`, `test` (29 tests), `build` y `db:verify` ejecutados sin errores.
Smoke tests reales contra Supabase remoto: **27/27** en `smoke-stage3.mjs` (creación de tenant, trigger de identidad, RLS positiva/negativa por rol, cambio de rol/estado, protección del último admin, borrador/publicación/versionado de rutinas, archivado, notificaciones, auditoría y limpieza en cascada), **9/9** en `smoke-super-admin.mjs`, **10/10** en `smoke-gym-owner.mjs` y **15/15** en `smoke-stage4.mjs`.
`npm run db:verify` también intenta generar `src/types/supabase.generated.ts` (requiere Docker/Podman); mientras tanto se usa `src/types/database.ts`.

## Estructura

- `src/app`: rutas App Router (`(auth)`, `(dashboard)`, `(member)`, `proxy.ts`, Route Handlers)
- `src/features`: módulos verticales (acciones, componentes, esquemas, queries)
- `src/components`: `ui` (shadcn/ui) y `shared` (componentes reutilizables)
- `src/lib`: Supabase, autenticación/permisos, validación Zod, errores, auditoría
- `src/types/database.ts`: tipos del esquema
- `supabase/migrations`: migraciones SQL versionadas (`0001`–`0014`)
- `scripts`: verificación de BD, aplicación de migraciones, bootstrap y smoke test
- `docs`: decisiones técnicas, modelo de datos, permisos, integraciones externas y plan de Etapa 3

## Documentación

- [Cómo levantar en local](docs/LOCAL_SETUP.md)
- [Arquitectura](docs/architecture.md)
- [Modelo de datos](docs/data-model.md)
- [Roles y permisos](docs/permissions.md)
- [Integraciones externas](docs/external-integrations.md)
- [Plan Etapa 3](docs/PLAN_ETAPA_3.md)

## Seguridad

- `SUPABASE_SERVICE_ROLE_KEY` solo en servidor (`src/lib/supabase/admin.ts`); nunca se importa en Client Components.
- Aislamiento por `gym_id` en RLS + FK compuestas `(gym_id, entity_id)` + helpers `SECURITY DEFINER` con `search_path = ''` + validación de roles en servidor.
- Auditoría append-only de operaciones sensibles mediante triggers (`prevent_audit_mutation` bloquea modificaciones de usuarios; solo el borrado en cascada de un tenant por `service_role` está permitido).
- Protección del último administrador activo en servidor y en PostgreSQL (`prevent_last_admin_removal`).
- Sin pagos ni cobros simulados: `payments.status = 'confirmed'` exige confirmación manual de un admin o webhook verificable.
