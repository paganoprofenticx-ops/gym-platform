# Roles y permisos

Matriz implementada en `src/lib/auth/permissions.ts` y reforzada en `supabase/migrations/0004_rls.sql`, `0013_super_admin.sql`, `0018_attendance_and_isolation.sql` y `0019_training_slots.sql`.

| Permiso | Super admin | Admin | Entrenador | Alumno |
|---|:---:|:---:|:---:|:---:|
| `dashboard:view` | ✅ | ✅ | ✅ | — |
| `students:read:all` / `students:write` | ✅ | ✅ | — | — |
| `students:read:assigned` | ✅* | — | ✅ | — |
| `students:read:self` / `students:update:self` | — | — | — | ✅ |
| `trainers:write`, `exercises:write` | ✅ | ✅ | — | — |
| `routines:write:all` | ✅ | ✅ | — | — |
| `routines:write:assigned`, `routines:read:assigned` | ✅* | — | ✅ | — |
| `routines:read:self` | — | — | — | ✅ |
| `workouts:read:assigned`, `progress:read:assigned` | ✅ | ✅ | ✅ | — |
| `workouts:write:self`, `progress:write:self` | — | — | — | ✅ |
| `memberships:manage`, `payments:manage` | ✅ | ✅ | — | — |
| `memberships:read:self`, `payments:read:self` | — | — | — | ✅ |
| `settings:manage`, `users:invite`, `audit:read`, `notifications:broadcast` | ✅ | ✅ | — | — |
| `gyms:manage`, `super_admins:manage` | ✅ | — | — | — |
| `attendance:scan` | ✅ | ✅ | ✅ | — |
| `attendance:pass:self` | — | — | — | ✅ |
| `training_slots:write`, `training_bookings:manage` | ✅ | ✅ | ✅ | — |
| `training_bookings:book:self` | — | — | — | ✅ |

\* El super administrador opera sobre el **gimnasio activo** con permisos de admin; además puede cambiar de gimnasio y administrar la plataforma.

## Rol `super_admin` (migración `0013`)

- `is_super_admin()` verifica una membresía `super_admin` activa en cualquier gimnasio (SECURITY DEFINER, `search_path = ''`).
- `has_role('admin')` devuelve `true` para un `super_admin` en su gimnasio activo, por lo que hereda todos los permisos/RLS de administrador sin duplicar políticas.
- `select_active_gym(gym_id)` permite a un `super_admin` activar **cualquier** gimnasio y le crea/activa una membresía `admin` local para preservar la FK compuesta de `user_active_gym`.
- Políticas adicionales: `gyms_super_admin_all`, `gym_members_super_admin_all`, `profiles_super_admin_select`, `audit_logs_super_admin_select`.
- `/gimnasios` (solo `gyms:manage`): crear, editar, activar y borrar gimnasios vacíos, y asignar el administrador dueño de cada gimnasio (`createGymOwnerAction`, contraseña directa sin SMTP; no escala a `super_admin`).
- Solo un `super_admin` puede invitar, asignar, degradar o desactivar a otro `super_admin` (UI, Server Actions y `prevent_last_admin_removal`).

## Notas de aplicación

- El rol se lee en cada request desde `gym_members` (y `is_super_admin()`), no del JWT. Un cambio de rol toma efecto inmediato.
- `requireRole("admin" | "trainer", ...)` admite implícitamente a `super_admin`, y `isAdminRole(role)` unifica las ramas de administrador en Server Actions y componentes; `requireRole("student")` se evalúa estrictamente.
- `students:update:self` está restringido por columnas mediante `prevent_student_self_escalation()`: solo `phone`, `email`, `address` y `avatar_path` son editables por el alumno.
- `notifications` permite al alumno únicamente marcar `read_at` (`prevent_notification_tampering`).
- `apply_confirmed_payment(p_payment_id)` exige `has_role('admin')` o `service_role`; un pago `confirmed` requiere `recorded_by` (admin del gym) o `provider` + `external_reference` (webhook de Mercado Pago con firma HMAC válida y importe/moneda verificados contra la API oficial). `prevent_payment_forgery` bloquea confirmaciones manuales falsificadas.
- Storage: rutas `{gym_id}/profiles/{user_id}/...` (propio o admin) y `{gym_id}/exercises/...` (solo admin; lectura de todo el gimnasio, escritura solo admin). `getExerciseMediaUrlAction` valida la ruta y entrega URLs firmadas de 1 h.
- `push_subscriptions`: cada usuario gestiona solo sus propias suscripciones de su gimnasio activo (`push_own_all`); el admin puede leer las del tenant (`push_admin_select`). `/api/push/subscribe` y `/api/push/unsubscribe` exigen sesión y validan el payload con Zod; la entrega VAPID ocurre solo en servidor (`src/lib/push/deliver.ts`).
- `attendance_logs` y pase QR: `/api/access-pass` emite un token HMAC rotativo de corta duración solo para el alumno autenticado con membresía activa; `/asistencia` valida la firma, el vencimiento y el gimnasio en servidor antes de registrar el acceso (`attendance:scan`).
- `training_slots` / `training_bookings`: los alumnos solo leen horarios activos y sus propias reservas; la disponibilidad agregada sale de `training_slots_availability` (sin identidades de terceros). `book_training_slot`, `cancel_training_booking` y `set_training_booking_attendance` validan pertenencia, permisos, membresía/plan, cupo y fecha bajo `SECURITY DEFINER` con `search_path = ''` y `pg_advisory_xact_lock`; no existe INSERT/UPDATE/DELETE directo para alumnos.
- `anon` no tiene permisos sobre ninguna tabla de negocio; `webhook_events` y `sync_conflicts` (escritura) quedan reservados a Service Role / admin.
