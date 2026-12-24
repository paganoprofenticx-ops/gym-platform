# Plan completo — Gym Platform (KINETIC)

> Fuente de seguimiento para avances y pendientes.  
> Última actualización: 2026-12-23.

## Contexto
- **Producto:** PaaS web para gimnasios (Mobile First), multi-tenant desde el día 1.
- **Stack:** Next.js App Router + React 19 + TS strict + Tailwind v4 + shadcn/ui + Supabase (Postgres/Auth/Storage/RLS) + RHF + Zod + Recharts + PWA (`public/sw.js` + `idb`).
- **Roles:** `super_admin`, `admin`, `trainer`, `student`. Permisos en frontend, Server Actions y RLS.
- **Proyecto Supabase:** `tfgrwfxxhtrnpozknszw` (pooler `aws-0-us-west-2.pooler.supabase.com:5432`).
- **Ruta del proyecto:** `C:\Users\matia\.gemini\antigravity-ide\scratch\gym-platform`.

## Reglas de trabajo
- [x] Trabajar etapa por etapa y verificar antes de avanzar.
- [x] Sin funcionalidad falsa, sin hardcode de persistencia, sin botones muertos.
- [x] Sin `SUPABASE_SERVICE_ROLE_KEY` en cliente; sin pagos simulados.
- [x] `ARS` + `America/Argentina/Buenos_Aires`.
- [x] Invitación de usuarios solo por admin (signup público desactivado).
- [x] Mantener README/docs actualizados.

## Estado por etapas

### Etapa 1 — Arquitectura / base de producto
- [x] Estructura App Router definida (`/panel`, `/mi`, auth).
- [x] Identidad visual KINETIC (graphite `#0b0d0f` + lime `#b8ff3c`).
- [x] Modelo de roles/permisos definido.
- [x] Decisiones técnicas documentadas.

### Etapa 2 — Infraestructura Supabase (VERIFICADA)
- [x] Migraciones `0001`–`0013` aplicadas en remoto.
- [x] `npm run db:verify` pasó: 23 tablas con RLS, 22 funciones, policies, 2 buckets privados, grants CRUD de `service_role`, aislamiento tenant OK, cron `refresh-membership-statuses` `15 0 * * *`.
- [x] `typecheck`, `lint`, `test`, `build` limpios en etapa 2.
- [x] Docs: `README.md`, `docs/{architecture,data-model,permissions,external-integrations}.md`.
- [ ] **Pendiente técnico:** regenerar tipos oficiales Supabase (`db:types`) cuando haya Docker/Podman; hoy `src/types/database.ts` es manual y se mantiene alineado a las migraciones.

### Etapa 3 — Panel administrativo (IMPLEMENTADA Y VERIFICADA)
Objetivo: CRUDs reales y operables para admin/trainer, con RLS y auditoría.

#### 3.1 Fundaciones UI/validación
- [x] Dependencias Radix: `@radix-ui/react-dialog`, `@radix-ui/react-select`.
- [x] `src/lib/validation/gym.ts` (students/trainers/categories/exercises/routines).
- [x] `src/components/ui/{dialog,select}.tsx`, `src/components/shared/{confirm-dialog,pagination}.tsx`.
- [x] `src/features/dashboard/components/nav.tsx` (navegación por permisos).
- [x] `src/app/(dashboard)/layout.tsx` con sidebar desktop + nav mobile.
- [x] `src/lib/supabase/query.ts` (`sanitizeOrValue`, `parsePositiveInt`).

#### 3.2 Alumnos
- [x] Actions: `saveStudentAction`, `setStudentStatusAction`, `deleteStudentAction`.
- [x] Form RHF+Zod con vínculo `user_id`; manager tabla/dialogs; búsqueda, filtro de estado y paginación.
- [x] Ficha `/alumnos/[id]`: membresías, pagos, rutinas, sesiones, mediciones; finanzas solo con permiso.
- [x] Verificado: admin ve todo; trainer solo asignados; alumno no accede.

#### 3.3 Entrenadores
- [x] Actions: `saveTrainerAction`, `setTrainerStatusAction`, `deleteTrainerAction`.
- [x] Form/Manager y página `/entrenadores`; vínculo `user_id` y escritura solo admin.

#### 3.4 Ejercicios + categorías
- [x] Actions: CRUD de categorías/ejercicios, validación de categoría y borrado con conflicto FK.
- [x] Forms/Manager y página `/ejercicios`.
- [x] Categorías base (`gym_id = null`) protegidas de edición/borrado en UI y RLS.
- [ ] Estrategia de media (`media_path`): hoy se valida ruta + `media_type`; el upload a Storage `exercise-media` se implementa junto con el módulo de multimedia (ubicado en etapa posterior).

#### 3.5 Rutinas
- [x] Actions: `saveRoutineAction`, `publishRoutineAction`, `createRoutineVersionAction`, `deleteRoutineAction` (solo borradores).
- [x] Helpers SQL `0008`: `archive_student_routines` y `notify_gym_user` (SECURITY DEFINER, validan pertenencia/rol).
- [x] Editor visual: días, ejercicios, series/reps/carga/descanso/ejecución, orden, guardar/publicar/versionar.
- [x] Páginas: `/rutinas`, `/rutinas/nueva`, `/rutinas/[id]`.
- [x] Verificado: trainer solo rutinas con `trainer_id` propio y alumnos asignados; admin puede crear plantillas sin entrenador; publicar archiva la anterior y notifica; versión 2 clona y archiva V1; `routine_days`/`routine_exercises` se restringen al tenant con `0009`.

#### 3.6 Usuarios / invitaciones / roles
- [x] `inviteUserAction` (admin only, Service Role en servidor, metadata `role` + `gym_id`).
- [x] `src/features/users/actions.ts`: `updateMemberRoleAction`, `setMemberStatusAction`, protección del último administrador activo.
- [x] `src/app/(dashboard)/usuarios/page.tsx`: listado, invitación, cambio de rol/estado.
- [x] Verificado: `handle_new_auth_user` crea `profiles`, `gym_members` y `user_active_gym` correctos; trigger `prevent_last_admin_removal` bloquea degradar al último admin.

#### 3.7 Auditoría
- [x] `src/app/(dashboard)/auditoria/page.tsx` (solo admin, `audit:read`), paginada y filtrable por acción/entidad.
- [x] Verificado: RLS devuelve 0 filas a alumnos y entrenadores; `audit_logs` append-only para sesiones de usuario.

#### 3.8 Dashboard admin con métricas reales
- [x] `/panel`: conteos reales, pagos/auditoría recientes, gráfico Recharts de ingresos de los últimos 6 meses (ARS, `America/Argentina/Buenos_Aires`) y accesos rápidos.
- [x] Estado vacío útil y permisos acotados por rol.

#### 3.9 Calidad / pruebas / docs
- [x] Rol `super_admin` (migración `0013`): `is_super_admin()`, herencia de `has_role('admin')`, `select_active_gym` cross-tenant, políticas de plataforma, `/gimnasios`, permisos `gyms:manage` y `super_admins:manage`, `bootstrap-admin.mjs --super`. Smoke real `scripts/smoke-super-admin.mjs`: **9/9 OK**.
- [x] Alta directa del administrador dueño de cada gimnasio desde `/gimnasios` (`createGymOwnerAction`, sin depender de SMTP). Smoke end-to-end `scripts/smoke-gym-owner.mjs`: **10/10 OK**.
- [x] Tests unitarios etapa 3: 22 tests en total.
- [x] `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run db:verify` sin errores.
- [x] Smoke test real contra Supabase (`node scripts/smoke-stage3.mjs`): **27/27 verificaciones OK** (CRUD, RLS positiva/negativa, cambio de rol/estado, publicación, archivado, notificaciones, auditoría y limpieza en cascada).
- [x] `README.md` y docs actualizados.
- [x] Reporte de cierre de Etapa 3 para aprobación.

## Correcciones relevantes descubiertas en verificación real
- `0008_routine_publish_helpers.sql`: RPCs para archivar rutinas y notificar al alumno bajo RLS.
- `0009_tighten_routine_exercises_rls.sql`: cierra rama de admin sin control de `gym_id`.
- `0010_service_role_grants.sql`: grants CRUD explícitos a `service_role` (las migraciones aplicadas por `postgres` no heredan los default privileges de `supabase_admin`); sin esto fallaban invitaciones y auditoría.
- `0011_fix_audit_logging.sql`: `write_audit_log()` soporta tablas sin columna `gym_id` (`gyms`, `profiles`) y omite auditoría del DELETE de `gyms`.
- `0012_service_role_cleanup.sql`: corrige `prevent_last_admin_removal` (un trigger `BEFORE` que devolvía `NULL` omitía silenciosamente los cambios de rol/estado permitidos; ahora devuelve `OLD`/`NEW`) y permite el borrado en cascada de un tenant por `service_role` sin debilitar el guard de último administrador ni el append-only para usuarios.
- `0013_super_admin.sql`: agrega el rol `super_admin` de plataforma, `is_super_admin()`, herencia de `has_role('admin')`, cambio de gimnasio activo sin membresía previa y políticas cross-tenant acotadas a super-admins.
- `0014_fix_workout_sessions_rls.sql`: `sessions_read` evaluaba `is_own_workout_session(id)` (función `STABLE` que consulta la misma tabla); durante el upsert `INSERT ... ON CONFLICT DO UPDATE` la instantánea de la función no veía la fila candidata y PostgreSQL devolvía `42501`. La política ahora evalúa columnas de la fila directamente.
- `0015_memberships_payments.sql`, `0016_billing_webhook_support.sql`, `0017_guard_payment_status.sql`: vínculo `payments.plan_id`, unicidad de `external_reference`/`provider_payment_id`, RPC `apply_confirmed_payment` idempotente y permiso controlado de `service_role` en `prevent_payment_forgery` para webhooks verificados; impide confirmar pagos anulados/reembolsados.

### Etapa 4 — Aplicación del alumno (IMPLEMENTADA Y VERIFICADA)
- [x] `/mi` con pestañas Entrenar / Progreso / Avisos (`src/app/(member)/mi/page.tsx`, `src/features/member/components/`).
- [x] Detalle de rutina publicada (días, ejercicios, series objetivo), registro de sesiones/series/reps/carga/RPE, historial y volumen real.
- [x] Mediciones corporales (`saveMeasurementAction`) y notificaciones con marca de leído (`markNotificationReadAction`).
- [x] Offline-first con `idb` (`pending_workouts`, `snapshot`), `useOnline()` vía `useSyncExternalStore`, UUIDs deterministas e `syncWorkoutAction` idempotente por `(gym_id, client_uuid)` y `(workout_exercise_id, client_id)`.
- [x] Permisos `workouts:write:self`, `progress:write:self`, `notifications:read:self`, `notifications:update:self` en UI, Server Actions y RLS.
- [x] Tests unitarios: 29 tests en total (`tests/unit/member-offline.test.ts` incluido).
- [x] `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run db:verify` sin errores.
- [x] Smoke real `node scripts/smoke-stage4.mjs`: **15/15 verificaciones OK** (render, actions, sync idempotente, unicidad de sesión/ejercicio/series, rechazo de ejercicios ajenos y series duplicadas, mediciones, notificación y limpieza).
- [x] Regresión: `smoke-stage3.mjs` **27/27**, `smoke-super-admin.mjs` **9/9**, `smoke-gym-owner.mjs` **10/10**.

### Etapa 5 — Membresías y pagos (IMPLEMENTADA Y VERIFICADA)
- [x] `/membresias` (solo admin): planes ARS con duración/beneficios/frecuencia, alta/renovación/cancelación de membresías, pagos manuales confirmados/pendientes, anulación de pendientes y `refresh_membership_statuses()` para vencimientos + notificaciones.
- [x] RPC atómico e idempotente `apply_confirmed_payment` (`0015`–`0017`): activa o renueva la membresía, vincula `payments.membership_id`, bloquea pagos anulados/reembolsados y exige admin del gimnasio o `service_role`.
- [x] Mercado Pago Checkout Pro real + webhook firmado `/api/webhooks/mercadopago`: validación HMAC-SHA256 de `x-signature` con tolerancia de 10 min, idempotencia en `webhook_events`, verificación del pago contra `GET /v1/payments/{id}`, control de `external_reference`/importe/moneda y activación solo de pagos `approved`. Sin credenciales no se simulan cobros (`503` / sin botones).
- [x] `/mi` incorpora pestaña **Membresía**: membresía vigente, planes disponibles, checkout online si está configurado e historial de pagos confirmados.
- [x] Tests unitarios: 37 tests en total (`tests/unit/billing.test.ts` incluido).
- [x] `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run db:verify` sin errores.
- [x] Smoke real `node scripts/smoke-stage5.mjs`: **27/27 verificaciones OK** (actions, plan/pago/membresía, idempotencia, rechazo de pago anulado, RLS, vencimientos, sin checkout simulado y limpieza).
- [x] Regresión: `smoke-stage3.mjs` **27/27**, `smoke-super-admin.mjs` **9/9**, `smoke-gym-owner.mjs` **10/10**, `smoke-stage4.mjs` **15/15**.

## Pendientes del plan original (Etapas 6–7)
- [ ] **Etapa 6 — PWA y offline:** `manifest.ts`, íconos PNG/splash, `public/sw.js`, Web Push (claves VAPID) y upload de media de ejercicios a Storage `exercise-media` (la cola offline con `idb` y la sincronización de entrenamientos ya se implementaron en Etapa 4).
- [ ] **Etapa 7 — QA y optimización:** tests E2E, auditoría de rendimiento/seguridad y preparación de lanzamiento (HTTPS, SMTP, MFA, timezone de producción).

## Pendientes / riesgos conocidos
- [ ] Generar tipos oficiales con `npm run db:types` cuando haya Docker/Podman (hoy tipos manuales sincronizados con `0017`).
- [ ] Configurar `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_SECRET` y registrar `https://<dominio>/api/webhooks/mercadopago` (topic `payment`) en Tus integraciones para habilitar cobros online reales.
- [ ] Configurar SMTP en Supabase para que lleguen los correos de invitación y recuperación (el alta de dueños/admin ya funciona sin SMTP).
- [ ] Reemplazar la contraseña temporal `admin1234` del super admin por una segura y activar MFA antes de exponer la app.
- [x] Bootstrap: gimnasio `KINETIC` (`kinetic`) y super administrador creados en la BD remota. Sin datos de negocio de prueba.
- [x] Repositorio Git (`https://github.com/paganoprofenticx-ops/gym-platform.git`, rama `main`) con todo commiteado y pusheado.

## Comandos útiles
```powershell
# En la raíz del proyecto
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm run db:verify

# Aplicar migración SQL nueva al remoto
powershell -ExecutionPolicy Bypass -File scripts/apply-migration.ps1 -MigrationFile supabase/migrations/000X_nombre.sql

# Smoke real de RLS / rutinas / auditoría (crea y borra datos efímeros)
node scripts/smoke-stage3.mjs

# Alta inicial de gimnasio + primer admin
$env:BOOTSTRAP_ADMIN_PASSWORD = "ContraseñaSegura"
node scripts/bootstrap-admin.mjs --gym "KINETIC" --slug "kinetic" --name "Admin" --email "admin@ejemplo.com"
```
