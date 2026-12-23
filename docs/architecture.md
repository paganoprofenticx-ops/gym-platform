# Arquitectura

## Decisiones técnicas (Etapa 2)

1. **Multi-tenant por `gym_id` con pertenencia separada de identidad.** `profiles` refleja `auth.users` sin rol; `gym_members` guarda `(gym_id, user_id, role)`. El gimnasio activo se resuelve en servidor desde `user_active_gym` (escrito solo por `select_active_gym()`), de modo que el cliente no puede elegir un tenant arbitrario ni escalar roles mediante metadata del JWT.
2. **FK compuestas `(gym_id, entity_id)`.** Las relaciones principales incluyen `gym_id` en la clave foránea, lo que impide referencias cruzadas entre gimnasios aun si una política RLS fallara.
3. **Capa de permisos en tres niveles.** `src/lib/auth/permissions.ts` (UI y Server Actions), `src/lib/auth/guards.ts` (lectura de rol desde PostgreSQL), `supabase/migrations/0004_rls.sql` (barrera final en DB). Las funciones helper de RLS son `SECURITY DEFINER` con `search_path = ''` para evitar recursión y búsqueda de funciones no confiables.
4. **Servidor por defecto.** Las páginas son Server Components; los Client Components se limitan a formularios interactivos y acciones del usuario. `src/proxy.ts` (convención Next 16, reemplaza `middleware`) refresca la sesión y protege rutas.
5. **Errores centralizados.** `src/lib/errors.ts` define `AppError` y traduce `ZodError` y códigos PostgreSQL a mensajes seguros para UI, sin exponer detalles internos.
6. **Auditoría.** Triggers `write_audit_log()` registran INSERT/UPDATE/DELETE en tablas sensibles; `audit_logs` es append-only (RLS + trigger `prevent_audit_mutation`). `logSystemAudit()` cubre eventos de Auth.
7. **Fechas y moneda.** `America/Argentina/Buenos_Aires` y `ARS` por defecto en `gyms`; montos `numeric(12,2)` (nunca `float`). Las consultas de vencimientos usan `current_date` de PostgreSQL; configurar `ALTER DATABASE <db> SET TIMEZONE = 'America/Argentina/Buenos_Aires'` al aprovisionar producción.

## Rutas base

| Ruta | Layout | Acceso |
|---|---|---|
| `/login`, `/forgot-password`, `/reset-password` | `(auth)` | Público |
| `/auth/callback` | Route Handler | Intercambio de código PKCE |
| `/` | Server Component | Redirige a `/panel` (staff) o `/mi` (alumno) |
| `/panel` | `(dashboard)` | `admin`, `trainer` |
| `/mi` | `(member)` | `student` |

## Verificación de migraciones y RLS

Las migraciones `0001`–`0013` están aplicadas en el proyecto remoto y verificadas con `npm run db:verify` y los smoke tests reales (`scripts/smoke-stage3.mjs`, `scripts/smoke-super-admin.mjs`, `scripts/smoke-gym-owner.mjs`). Para un entorno local con Docker:

```bash
supabase start          # o: supabase link --project-ref <ref>
supabase db reset       # aplica 0001..0013
npm run db:types        # regenera tipos oficiales (requiere Docker/Podman)
```

Comprobaciones mínimas de aislamiento (ejecutar como `authenticated` con JWT de cada rol):
- Un usuario de gimnasio A no puede `SELECT` filas de `students`, `routines`, `payments`, `exercises` ni `audit_logs` de gimnasio B.
- Un entrenador no puede `SELECT` ni `UPDATE` `payments`, `membership_plans`, `audit_logs` ni `gym_members`.
- Un alumno no puede `UPDATE` `dni`, `status`, `trainer_id` ni `first_name` en `students` (trigger `prevent_student_self_escalation`).
- Un entrenador no puede confirmar un pago (RLS + `prevent_payment_forgery`).
- No se puede eliminar al último administrador activo de un gimnasio (`prevent_last_admin_removal`).
- Objetos de Storage sin prefijo `{gym_id}/` son rechazados.
