# Roles y permisos

Matriz implementada en `src/lib/auth/permissions.ts` y reforzada en `supabase/migrations/0004_rls.sql`.

| Permiso | Admin | Entrenador | Alumno |
|---|:---:|:---:|:---:|
| `dashboard:view` | ✅ | ✅ | — |
| `students:read:all` / `students:write` | ✅ | — | — |
| `students:read:assigned` | — | ✅ | — |
| `students:read:self` / `students:update:self` | — | — | ✅ |
| `trainers:write`, `exercises:write` | ✅ | — | — |
| `routines:write:all` | ✅ | — | — |
| `routines:write:assigned`, `routines:read:assigned` | — | ✅ | — |
| `routines:read:self` | — | — | ✅ |
| `workouts:read:assigned`, `progress:read:assigned` | ✅ | ✅ | — |
| `workouts:write:self`, `progress:write:self` | — | — | ✅ |
| `memberships:manage`, `payments:manage` | ✅ | — | — |
| `memberships:read:self`, `payments:read:self` | — | — | ✅ |
| `settings:manage`, `users:invite`, `audit:read`, `notifications:broadcast` | ✅ | — | — |

## Notas de aplicación

- El rol se lee en cada request desde `gym_members`, no del JWT. Un cambio de rol toma efecto inmediato.
- `students:update:self` está restringido por columnas mediante `prevent_student_self_escalation()`: solo `phone`, `email`, `address` y `avatar_path` son editables por el alumno.
- `notifications` permite al alumno únicamente marcar `read_at` (`prevent_notification_tampering`).
- Storage: rutas `{gym_id}/profiles/{user_id}/...` (propio o admin) y `{gym_id}/exercises/...` (solo admin).
- `anon` no tiene permisos sobre ninguna tabla de negocio; `webhook_events` y `sync_conflicts` (escritura) quedan reservados a Service Role / admin.
