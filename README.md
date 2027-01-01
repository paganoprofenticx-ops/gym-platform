# KINETIC · Plataforma de gestión integral para gimnasios

SaaS multi-tenant **Mobile First / PWA** construido con Next.js (App Router), TypeScript estricto, Tailwind CSS, shadcn/ui y Supabase (PostgreSQL + Auth + Storage + RLS).

## Estado del proyecto

| Etapa | Estado |
|---|---|
| 1. Arquitectura y planificación | ✅ Aprobada |
| 2. Infraestructura | ✅ Implementada y verificada contra Supabase remoto |
| 3. Panel administrativo + super_admin | ✅ Implementada y verificada contra Supabase remoto |
| 4. Aplicación del alumno (offline-first) | ✅ Implementada y verificada contra Supabase remoto |
| 5. Membresías y pagos | ✅ Implementada y verificada contra Supabase remoto |
| 6. PWA y offline | ✅ Implementada y verificada contra Supabase remoto |
| 7. QA, turnos y preparación de lanzamiento | ✅ Implementada y verificada contra Supabase remoto y Chromium |

## Requisitos

- Node.js 22+ y npm
- Supabase CLI (para desarrollo local con Docker) o un proyecto Supabase remoto
- Docker (solo para `supabase start` / generación de tipos)

## Puesta en marcha

1. Copiar variables de entorno y completar con valores reales:
   ```bash
   cp .env.example .env.local
   ```
2. Aplicar migraciones (`0001`–`0025`):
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
| `/membresias` | `memberships:manage` / `payments:manage` (admin) | Planes ARS, asignación/renovación/cancelación de membresías, pagos manuales y confirmación, actualización de vencimientos |
| `/asistencia` | `attendance:write` (admin/trainer/super_admin) | Escáner QR con token rotativo validado en servidor y registro en `attendance_logs` |
| `/turnos` | `training_slots:write` (admin/trainer/super_admin) | Horarios semanales, cupos, modalidad personalizada/grupo, agenda diaria, registro manual de reservas y asistencia |

## Módulo del alumno (Etapa 4)

`/mi` ofrece seis pestañas (**Entrenar**, **Turnos**, **Pase**, **Progreso**, **Plan**, **Avisos**) con rutina publicada, registro de series/reps/carga/RPE, reserva de turnos, pase QR rotativo de acceso, historial de sesiones y volumen, mediciones corporales, membresía/pagos confirmados y notificaciones.

El registro de entrenamientos es **offline-first**: los cambios se guardan en IndexedDB (`idb`, stores `pending_workouts` y `snapshot`) con UUID deterministas para `workout_exercises.id` y `workout_sets.client_id`. La sincronización (`syncWorkoutAction`) es idempotente por `(gym_id, client_uuid)` y reintenta sin duplicar sesiones, ejercicios ni series. Auto-sync drena sesiones `completed` al recuperar conexión; el botón **Sincronizar** incluye también las `in_progress`. El caché local de `/mi` se activa sin conexión.

La migración `0014_fix_workout_sessions_rls.sql` corrige la política `sessions_read` para evaluar columnas de la fila en lugar de una función `STABLE` que consulta la misma tabla; sin este cambio, el upsert `INSERT ... ON CONFLICT DO UPDATE` fallaba con `42501`.

## Módulo de membresías y pagos (Etapa 5)

`/membresias` (solo admin) gestiona planes en ARS, duración/beneficios, alta/renovación/cancelación de membresías, cobros manuales (confirmados o pendientes) y `refresh_membership_statuses()` para vencer membresías y notificar al alumno.

La confirmación pasa siempre por el RPC atómico e idempotente `apply_confirmed_payment(p_payment_id)` (`0015`–`0017`): activa o renueva la membresía del alumno y vincula `payments.membership_id`, sin duplicar filas al reintentar y bloqueando pagos anulados/reembolsados. Un pago confirmado exige `recorded_by` de un admin del gimnasio o un webhook verificado.

**Pago en el local:** los alumnos no tienen checkout online; en `/mi` solo consultan planes, membresía y pagos confirmados, y abonan directamente en el gimnasio con el medio que elijan. El admin registra el cobro manual desde `/membresias`, lo que activa o renueva la membresía de forma atómica. El webhook `/api/webhooks/mercadopago` (firma HMAC-SHA256, deduplicación en `webhook_events` y verificación contra la API oficial) permanece para pagos online preexistentes, sin simulaciones. Ver [docs/external-integrations.md](docs/external-integrations.md).

## PWA, notificaciones push y media de ejercicios (Etapa 6)

`src/app/manifest.ts`, `public/sw.js`, `public/offline.html`, `public/icons/*.png` (192/512/maskable 512, `apple-touch-icon` 180 y splash 1170×2532, generados por `npm run icons:generate`) y `src/components/shared/pwa-provider.tsx` convierten KINETIC en una PWA instalable. El Service Worker precarga el shell, sirve `_next/static` e íconos con cache-first, navegaciones con network-first y fallback a `/offline.html`; solo guarda HTML privado marcado con `X-Kinetic-Private: 1` (y `Vary: Cookie` en respuestas de proxy), y descarta esa caché al cerrar sesión o abrir `/login` para evitar fugas entre usuarios. Nunca cachea `/api/`.

**Web Push real (VAPID):** `npm run vapid:generate` crea el par de claves en `.env.local`. Con `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` configurados, el alumno activa/desactiva avisos desde **Avisos** en `/mi` (`/api/push/subscribe` y `/api/push/unsubscribe`, validados con Zod y protegidos por RLS), y `publishRoutineAction` / `refreshMembershipStatusesAction` entregan notificaciones reales vía `web-push`, limpiando suscripciones caídas (404/410). Sin credenciales VAPID el botón no se muestra y no se simulan envíos. iOS requiere la PWA instalada (16.4+).

**Media de ejercicios:** el formulario de `/ejercicios` sube imágenes/videos (JPG, PNG, WebP, MP4, WebM; máx. 20 MB) al bucket privado `exercise-media` bajo `{gym_id}/exercises/{uuid}.{ext}`, con RLS de solo admin para escribir y del mismo gimnasio para leer. `saveExerciseAction` valida que `media_path` pertenezca al gimnasio activo y `getExerciseMediaUrlAction` entrega URLs firmadas temporales (1 h); el alumno puede ver la demostración desde **Entrenar** en `/mi` (**Ver demo**).

## Sistema de turnos de entrenamiento (Etapa 7)

Pensado para gimnasios chicos con planes personalizados y grupos limitados. Migración `0019_training_slots.sql`:

- **Staff (`/turnos`):** crea/edita/pausa horarios semanales recurrentes (`training_slots`: día 0=domingo…6=sábado, hora, duración, cupo, modalidad `personalized`/`group`, entrenador, plan requerido opcional, sala y notas). En **Agenda del día** consulta las reservas por fecha, registra asistencia, cancela reservas y puede anotar alumnos manualmente.
- **Alumno (pestaña Turnos en `/mi`):** ve horarios y cupos libres de los próximos 7 días, reserva o cancela su lugar y consulta sus próximas reservas. La disponibilidad agregada se obtiene por RPC `training_slots_availability`, sin exponer la identidad de otros alumnos.
- **Integridad:** `book_training_slot`, `cancel_training_booking` y `set_training_booking_attendance` son `SECURITY DEFINER` con `search_path = ''`, bloqueo `pg_advisory_xact_lock` por `(turno, fecha)` para impedir sobrecupo concurrente, verificación de membresía activa y plan, ventana de reserva de hoy a +60 días en la zona horaria del gimnasio y unicidad parcial de reservas activas. RLS permite a los alumnos solo `SELECT` de sus propias reservas; el alta directa por cliente está bloqueada.

## Seguridad, asistencia QR y QA (Etapa 7)

- Pase QR rotativo (`/api/access-pass`, `src/lib/attendance/token.ts`) con firma HMAC y expiración corta, validado en servidor por `/asistencia` antes de escribir `attendance_logs`.
- `src/lib/security.ts` es una fachada estable sobre módulos SRP en `src/lib/security/*`: rate limiting sliding-window, extracción segura de IP tras proxy, CSP con nonce y defensas contra SSRF/open-redirect; `src/lib/timeout.ts` (`withTimeout`) y `src/lib/errors/*` (cadena ordenada de `ErrorRule` en `toAppError`) acotan latencias y muestran mensajes claros sin exponer detalles internos.
- Auditoría de seguridad (`node scripts/audit-security.mjs`), auditoría legal + ISO 9001 (`node scripts/audit-compliance.mjs`), E2E real en Chromium (`node scripts/e2e-stage7.mjs`) y diagnóstico de configuración pendiente (`node scripts/check-readiness.mjs`). Ver [docs/LAUNCH_CHECKLIST.md](docs/LAUNCH_CHECKLIST.md).

## Cumplimiento legal e ISO 9001:2015

- Documentos públicos versionados en `/legal` (`terminos`, `privacidad`, `cookies`, `aviso-legal`, `licencias`), `robots.txt` y `sitemap.xml`; la identidad del titular y el correo de privacidad se resuelven desde variables de entorno reales (sin datos inventados). Ver [docs/legal/CONFIGURACION_LEGAL.md](docs/legal/CONFIGURACION_LEGAL.md).
- Consentimiento expreso versionado (`legal_consents`, migración `0025_legal_compliance.sql`, sin IP) para términos, privacidad y datos sensibles de entrenamiento/salud; revocación y derechos ARCO / portabilidad (`data_subject_requests`, exportación JSON en «Mi perfil → Mis datos y derechos», seguimiento en `/auditoria`), con plazo de respuesta de 10 días hábiles conforme a Ley 25.326/27.699.
- Registro de actividades de tratamiento [ROPA](docs/legal/REGISTRO_TRATAMIENTOS.md), [plan de respuesta a brechas](docs/legal/PLAN_RESPUESTA_BRECHAS.md) e inventario verificable de [avisos de terceros y licencias](docs/legal/TERCEROS_LICENCIAS.md) (`npm run legal:notices` / `npm run legal:check`).
- Sistema de Gestión de Calidad documentado en [docs/iso-9001/](docs/iso-9001/00-MANUAL_CALIDAD.md): manual, política y objetivos medibles, matriz de procesos, control documental y de registros, riesgos, auditoría interna, revisión de dirección, CAPA y matriz cláusula a cláusula 4–10. Los controles técnicos son verificables; las actas, capacitaciones y DPAs son registros operativos a completar por el titular antes de una certificación formal.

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
node scripts/smoke-stage5.mjs      # Smoke real de planes, pagos, membresías y webhook (requiere dev server)
node scripts/smoke-stage6.mjs      # Smoke real de PWA, push/RLS y media firmada (requiere dev server)
node scripts/smoke-turnos.mjs      # Smoke real de turnos, cupos atómicos y RLS (requiere dev server)
$env:SMOKE_SUPER_EMAIL = "..."; $env:SMOKE_SUPER_PASSWORD = "..."
node scripts/e2e-stage7.mjs        # E2E real en Chromium (desktop admin + móvil alumno)
node scripts/audit-security.mjs    # Auditoría estática y de cabeceras HTTP
node scripts/audit-compliance.mjs  # Cumplimiento legal + ISO 9001 (npm run iso:check)
npm run legal:check                # Verifica avisos de licencias vs package.json
node scripts/check-readiness.mjs   # Diagnóstico de configuración manual pendiente
```

Estado actual: `typecheck`, `lint`, `test` (89 tests), `build` y `db:verify` ejecutados sin errores.
Smoke tests reales contra Supabase remoto: **27/27** en `smoke-stage3.mjs` (creación de tenant, trigger de identidad, RLS positiva/negativa por rol, cambio de rol/estado, protección del último admin, borrador/publicación/versionado de rutinas, archivado, notificaciones, auditoría y limpieza en cascada), **9/9** en `smoke-super-admin.mjs`, **10/10** en `smoke-gym-owner.mjs`, **15/15** en `smoke-stage4.mjs`, **27/27** en `smoke-stage5.mjs`, **23/23** en `smoke-stage6.mjs`, **19/19** en `smoke-turnos.mjs`, **15/15** en `e2e-stage7.mjs` y **15/15** en `audit-security.mjs`.
`npm run db:verify` también intenta generar `src/types/supabase.generated.ts` (requiere Docker/Podman); mientras tanto se usa `src/types/database.ts`.

## Estructura

- `src/app`: rutas App Router (`(auth)`, `(dashboard)`, `(member)`, `proxy.ts`, Route Handlers)
- `src/features`: módulos verticales (acciones, componentes, esquemas, queries)
- `src/components`: `ui` (shadcn/ui) y `shared` (componentes reutilizables)
- `src/lib`: Supabase, autenticación/permisos, validación Zod, errores, auditoría
- `src/types/database.ts`: tipos del esquema
- `supabase/migrations`: migraciones SQL versionadas (`0001`–`0025`)
- `scripts`: verificación de BD, aplicación de migraciones, bootstrap, smokes, E2E y auditorías
- `docs`: decisiones técnicas, modelo de datos, permisos, integraciones externas, documentación legal, SGC ISO 9001 y checklist de lanzamiento

## Documentación

- [Cómo levantar en local](docs/LOCAL_SETUP.md)
- [Arquitectura](docs/architecture.md)
- [Modelo de datos](docs/data-model.md)
- [Roles y permisos](docs/permissions.md)
- [Integraciones externas](docs/external-integrations.md)
- [Plan Etapa 3](docs/PLAN_ETAPA_3.md)
- [Checklist de lanzamiento](docs/LAUNCH_CHECKLIST.md)
- [Manual de Calidad ISO 9001:2015](docs/iso-9001/00-MANUAL_CALIDAD.md)
- [Configuración legal obligatoria](docs/legal/CONFIGURACION_LEGAL.md)

## Seguridad

- `SUPABASE_SERVICE_ROLE_KEY` solo en servidor (`src/lib/supabase/admin.ts`); nunca se importa en Client Components.
- Aislamiento por `gym_id` en RLS + FK compuestas `(gym_id, entity_id)` + helpers `SECURITY DEFINER` con `search_path = ''` + validación de roles en servidor.
- Auditoría append-only de operaciones sensibles mediante triggers (`prevent_audit_mutation` bloquea modificaciones de usuarios; solo el borrado en cascada de un tenant por `service_role` está permitido).
- Protección del último administrador activo en servidor y en PostgreSQL (`prevent_last_admin_removal`).
- Sin pagos ni cobros simulados: `payments.status = 'confirmed'` exige confirmación manual de un admin o webhook de Mercado Pago con firma HMAC verificada y pago consultado a la API oficial (`x-signature`, `webhook_events` para idempotencia).
- Sin notificaciones push simuladas: el envío requiere claves VAPID reales y `web-push` contra endpoints de suscripción registrados por el propio usuario; `VAPID_PRIVATE_KEY` nunca sale del servidor.
- Rate limiting en rutas sensibles, `withTimeout` en auth/asistencia/turnos/pase QR/sync offline, CSP con nonce, `Cache-Control: private, no-store` + `X-Kinetic-Private: 1` en páginas privadas y limpieza de caché privada del Service Worker al cerrar sesión.
