# Modelo de datos

Fuentes de verdad: `supabase/migrations/0001_schema.sql` ... las migraciones actuales, y `src/types/database.ts`.

## Grupos de entidades

| Grupo | Tablas |
|---|---|
| Tenants e identidad | `gyms`, `profiles`, `gym_members`, `user_active_gym` |
| Personas | `trainers`, `students` |
| Membresías y cobros | `membership_plans`, `memberships`, `payments` |
| Facturación de plataforma | `platform_subscriptions`, `platform_payments` |
| Biblioteca | `exercise_categories`, `exercises` |
| Rutinas | `routines`, `routine_days`, `routine_exercises` |
| Entrenamiento | `workout_sessions`, `workout_exercises`, `workout_sets`, `body_measurements` |
| Operación | `notifications`, `push_subscriptions`, `sync_conflicts`, `audit_logs`, `webhook_events` |

## Invariantes relevantes

- `gym_members(gym_id, user_id)` es única; `user_active_gym` referencia esa pareja.
- `students`, `trainers` y `gym_members` permiten vincular un `user_id` de Auth opcional (un socio puede existir sin acceso a la app).
- `routines` con `is_template = true` requieren `student_id IS NULL`.
- `routines.version` incrementa al publicar; las rutinas anteriores pasan a `archived` para conservar el historial del alumno.
- `workout_sessions(gym_id, client_uuid)` y `workout_sets(workout_exercise_id, client_id)` son únicas para idempotencia y merge offline (Etapa 6).
- `payments`: `status = 'confirmed'` exige `recorded_by` (admin del mismo gym verificado por trigger) o `provider` + `external_reference` (cobro real verificado).
- `gyms.logo_path` apunta a un objeto público del bucket `gym-logos`; es opcional y la interfaz conserva la marca KINETIC cuando no hay logo.
- `platform_subscriptions` registra por gimnasio el importe y vencimiento del abono a KINETIC; los administradores del gimnasio sólo leen su registro y el superadministrador gestiona el informe.
- `platform_payments` conserva el historial de pagos confirmados del abono de plataforma; `apply_platform_payment()` actualiza el período en una operación atómica e idempotente.

## Vencimientos

`refresh_membership_statuses()` marca `memberships.status = 'expired'` cuando `end_date < current_date` y emite notificaciones idempotentes de vencimiento y de próxima expiración (≤ 3 días). Se programa con `pg_cron` diariamente a las 00:15 (o se invoca desde una Edge Function programada si `pg_cron` no está disponible).
