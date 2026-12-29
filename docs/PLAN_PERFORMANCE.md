# Plan de rendimiento — navegación lenta entre pantallas

Fecha: 2026-12-28 · Alcance: latencia de navegación (cambio de pantalla) en Next.js + Supabase remoto.

## Estado de ejecución (2026-12-28)

**Fase 1 aplicada + quick wins sin migraciones:**
- `src/proxy.ts`: `getSession()` local en vez de `getUser()`; se omiten `/api/*` y prefetch RSC (`shouldSkipSessionCheck`), manteniendo `getUser()` en `getAuthContext()` y Server Actions.
- `src/lib/auth/guards.ts`: `cache()` de React + `Promise.all` de `current_gym_id`, `is_super_admin` y `gym_members`.
- `prefetch={false}` en `DashboardNav` y enlaces de perfil en layouts.
- `public/sw.js`: `cache.put()` en `event.waitUntil()`, caché `kinetic-v9` sincronizada con `src/lib/pwa/client.ts`.
- `loading.tsx` en `(dashboard)` y `(member)`.
- Quick wins: `getDashboardIdentity()` cacheado compartido layout↔`/panel` (elimina 3 queries duplicadas), `/panel` deja de consultar `payments` dos veces con ventanas solapadas, `/usuarios` paraleliza `listUsers` con `gym_members`, `signInAction` devuelve `/panel` o `/mi` (elimina el ciclo extra por `/`), Recharts y `@supabase/ssr` en cliente cargados bajo demanda, `optimizePackageImports`.
- Resultado estimado por navegación: `/panel` 25 → ~15 llamadas y ~12 → ~6 rondas; `/mi` ~32 → ~18; `/perfil` 19 → ~7; 0 llamadas de auth en prefetch del menú.
- Bundles first-load: `/panel` 984 → **578 KB** (-41%), `/ejercicios` 1108 → **851 KB** (-23%).
- Verificación: `typecheck`, `lint`, `npm test` (63/63), `build`, `audit-security` (17/17), `/api/access-pass` anónimo → 401 sin pasar por Auth del proxy.

**Fase 2 aplicada (migraciones `0021_auth_context.sql` y `0022_profile_last_sign_in.sql`):**
- 2.1 `public.auth_context()` (`security definer`, `stable`, `search_path = ''`, grant solo a `authenticated`): `getAuthContext()` pasa de 4 llamadas secuenciales a `Promise.all([getUser(), rpc("auth_context")])` = **1 RTT**, cacheado por request. `src/types/database.ts` actualizado.
- 2.2 `getDashboardIdentity()` (ya en Fase 1) y nuevo `getMemberIdentity()` cacheado: layout y página comparten identidad en `(dashboard)` y `(member)`.
- 2.3 `/mi` (`src/features/member/queries.ts`): las 22 queries en 5 olas pasan a **15 queries en 1 sola ola** con joins embebidos de PostgREST (`routines → routine_days → routine_exercises → exercises`, `workout_sessions → workout_exercises → workout_sets`); se unifican las dos consultas de `membership_plans` y se elimina la dependencia de `studentRow` en `training_bookings`.
- 2.4 `/panel`: una sola ola de 7 queries; pagos de 6 meses con `students` embebido reemplazan las dos consultas solapadas de `payments` + la consulta final de `students`.
- 2.5 `/usuarios`: `profiles.last_sign_in_at` mantenido por trigger sobre `auth.users` (migración 0022, con backfill); se elimina `createAdminClient().auth.admin.listUsers({ perPage: 1000 })` y el uso de Service Role en la carga de la página.
- 2.6 `src/features/routines/queries.ts`: `getRoutinesList()` embebe `routine_days`/`routine_exercises` en la consulta de rutinas (3 queries en 1 ola, sin escaneo global de tablas hijas).

**Fase 3 aplicada (parte de software):**
- 3.2 Destino tras login resuelto en `signInAction` (Fase 1), sin ciclo por `/`.
- 3.3 `/api/access-pass`: una sola ola de datos (`students` con `gyms` embebido + `memberships` en paralelo), más pausa del polling cuando la pestaña está oculta y renovación inmediata al volver (`access-pass-panel.tsx`). La ventana anti-captura del QR se mantiene en 20 s.
- 3.1 y 3.4 ya aplicadas en Fase 1.
- Verificación tras Fase 2–3: `typecheck`, `lint`, `npm test` (63/63), `build`, `audit-security` (17/17); migraciones aplicadas y validadas contra Supabase remoto (`auth_context()` como `super_admin`, trigger `on_auth_user_last_sign_in` probado en transacción revertida).

**Pendiente (solo decisión de infraestructura):** 3.5 región SSR en Vercel (`gru1`) y 3.6 posible migración del proyecto Supabase a `sa-east-1`.

**Estimación actual por navegación:** `/panel` 25 → ~11 llamadas / ~2 rondas; `/mi` ~32 → ~19 / ~2 rondas; `/perfil` 19 → ~5 / ~2 rondas; `/usuarios` 14 + Admin API → 3 / ~2 rondas; `/rutinas` 17 → ~5 / ~2 rondas.

## 1. Diagnóstico

### Medición de red (desde este entorno hacia el proyecto remoto)
`NEXT_PUBLIC_SUPABASE_URL = https://tfgrwfxxhtrnpozknszw.supabase.co` (región `aws-0-us-west-2`, Oregón):

| Request | Tiempo |
|---|---|
| `GET /rest/v1/gyms` (1ª, cold) | 1647 ms |
| `GET /rest/v1/gyms` (2ª) | 288 ms |
| `GET /rest/v1/gyms` (3ª) | 306 ms |
| `GET /auth/v1/user` | 412 ms |

Cada viaje a Supabase cuesta **~300–400 ms** de ida y vuelta. El render de React/Next.js es del orden de decenas de ms: **el cuello de botella es la cantidad de viajes secuenciales a Supabase por navegación, no el frontend**.

### Causa raíz
No existe **ninguna caché de request ni de datos** en `src/` (`cache()`, `unstable_cache`, `"use cache"` → 0 resultados). Encima, `src/proxy.ts:33,73` aplica `Cache-Control: private, no-store` a todas las rutas privadas, lo que **desactiva la caché del Router de Next.js y la caché HTTP**, y vuelve inútil la caché en línea del Service Worker. La doc de Next 16 instalada (`node_modules/next/dist/docs/app/getting-started/proxy.md:29-35`) desaconseja hacer data fetching lento en Proxy.

### Conteo real de llamadas a Supabase por navegación

| Ruta | Proxy | Auth (layout + página) | Queries layout | Queries página | **Total** | **Rondas seriales** |
|---|---|---|---|---|---|---|
| `/panel` (admin) | 1 `getUser` | 2×4 = 8 | 3 | 13 | **25** | ~12 |
| `/mi` (alumno) | 1 `getUser` | 2×4 = 8 | 2 | 22 | **~32–33** | ~14 |
| `/perfil` | 1 `getUser` | 3×4 = 12 | 3 | 3 | **19** | ~14 |
| `/rutinas` | 1 `getUser` | 2×4 = 8 | 3 | 5 | **17** | ~9 |
| `/alumnos` | 1 `getUser` | 2×4 = 8 | 3 | 3 | **15** | ~9 |
| `/usuarios` | 1 `getUser` | 2×4 = 8 | 3 | 1 + `listUsers(1000)` | **14 + Auth Admin** | ~10 |

Estimación: **~2–3,5 s de TTFB por cambio de pantalla** con esta latencia de red, de los cuales ~0,9–1,5 s son **auth repetida**. En `next dev` se suma compilación de Turbopack la primera vez que se visita una ruta (no ocurre en producción).

### Detalle de los cuellos de botella

1. **`src/proxy.ts:56-61`** → `supabase.auth.getUser()` en **cada** request que matchea. `getUser()` en `@supabase/auth-js` siempre hace `GET /auth/v1/user` por red (`GoTrueClient.js:2699`). El matcher (`:96-100`) no excluye RSC (`?_rsc=`, header `RSC: 1`) ni `/api/*`, así que cada `<Link>` del menú (`src/features/dashboard/components/nav.tsx`, 11 ítems sin `prefetch={false}`) paga un `getUser()` extra en hover/viewport.
2. **`src/lib/auth/guards.ts:15-43`** → `getAuthContext()` sin `cache()`: **4 llamadas estrictamente secuenciales** (`getUser()` → `rpc("current_gym_id")` → `rpc("is_super_admin")` → `select gym_members`), ejecutadas 2–3 veces por navegación (layout + página + queries). En `/perfil` se invoca 3 veces = 12 llamadas solo de auth. `src/lib/supabase/server.ts:12` tampoco memoiza `createClient()`.
3. **`/mi` — `src/features/member/queries.ts:148-511`**: 22 queries en 5 olas secuenciales (11 en paralelo → `routine_days` → `routine_exercises` → `exercises` faltantes → `workout_exercises` → `workout_sets` → 6 en paralelo incl. `rpc("training_slots_availability")`). El layout `(member)/layout.tsx:12-25` además consulta `students` y `profiles` para el nombre, datos que `getMemberHomeData` ya devuelve (`:389-396`).
4. **`/panel` — `src/app/(dashboard)/panel/page.tsx:82-174`**: duplica las **mismas 3 queries del layout** (`gyms.name`, `profiles.full_name`, `trainers.first_name`), consulta `payments` **3 veces** con ventanas solapadas (`:139-157`) y hace una query final en secuencia (`:170`).
5. **`/usuarios` — `src/app/(dashboard)/usuarios/page.tsx:28-41`**: `admin.auth.admin.listUsers({ perPage: 1000 })` en secuencia tras la query de miembros, solo para obtener `last_sign_in_at`.
6. **Sin `loading.tsx` en ninguna ruta**: Next bloquea el RSC completo y no hay streaming ni feedback visual; tampoco hay boundary donde detener el prefetch.
7. **Bundles de primera carga (`.next/diagnostics/route-bundle-stats.json`, JS sin comprimir)**: `/ejercicios` **1.108 KB** (275 KB de `@supabase/ssr` importado estáticamente en `src/features/exercises/components/exercise-media-upload.tsx:7` solo para `handleFile`), `/panel` **984 KB** (392 KB de Recharts importado estáticamente en `src/features/dashboard/components/income-chart.tsx:3`), `/mi` **851 KB**. Afectan a interactividad/fluidez en dispositivos medianos, no al TTFB.
8. **`public/sw.js:87-96`**: `await cache.put()` se ejecuta antes de devolver la respuesta de navegación (retiene el HTML), y como todo es `no-store`, ese cacheo nunca sirve HTML en línea: solo suma overhead (~10–40 ms).
9. **Sobre-fetch y invalidaciones masivas**: `select("*")` en varias páginas; `src/features/routines/queries.ts:23-28` carga **todas** las filas de `routine_days` y `routine_exercises` de todas las sedes solo para contar; `revalidatePath("/", "layout")` en 5 acciones de `src/features/gyms/actions.ts` + ~72 `revalidatePath` y ~22 `router.refresh()` en total.
10. **Polling**: `src/features/member/components/access-pass-panel.tsx` consulta `/api/access-pass` cada ~20 s (~9 llamadas a Supabase por tick, amplificadas por `getUser()` del proxy); no bloquea la navegación pero consume conexiones y rate limit.
11. **Login**: `router.push("/")` + `router.refresh()` → `src/app/page.tsx` llama `getAuthContext()` y redirige a `/panel` o `/mi`, pagando dos ciclos completos de auth.
12. **Fuentes/`next.config.ts`**: `next/font/google` se self-hostea en build (no añade TTFB); `next.config.ts` solo define cabeceras de seguridad, sin optimizaciones de caché/bundle.

## 2. Plan de optimización

### Fase 1 — Sin migraciones de BD, mayor impacto (-60 a -70% del TTFB)

| # | Cambio | Impacto | Riesgo |
|---|---|---|---|
| 1.1 | `src/proxy.ts`: `getSession()` en vez de `getUser()`; excluir del matcher las peticiones RSC (`?_rsc=` / header `RSC: 1`) y `/api/*` no críticos. `getUser()` se mantiene en `getAuthContext()` y Server Actions. | Elimina 1 RTT por cada request, click y prefetch. | Bajo: el gate sigue bloqueando anónimos; un usuario revocado es rechazado por `getAuthContext()`. |
| 1.2 | `src/lib/auth/guards.ts`: `cache()` de React sobre `getAuthContext()` + `Promise.all` de `current_gym_id`, `is_super_admin` y `gym_members`. | Dedupe layout/página/queries (en `/perfil`: de 12 llamadas a 4) y de 4 secuenciales a 2. | Bajo: `cache()` es por request, nunca comparte entre usuarios. |
| 1.3 | `prefetch={false}` en `DashboardNav` y navegación móvil. | Evita prefetch RSC costoso en hover/viewport. | Bajo. |
| 1.4 | `public/sw.js`: `cache.put()` dentro de `event.waitUntil()` (y subir `VERSION` a `kinetic-v9`). | No retiene la entrega del HTML. | Bajo. |
| 1.5 | `loading.tsx` en `(dashboard)` y `(member)` con skeleton del shell. | Feedback inmediato + permite streaming del RSC. | Bajo. |

### Fase 2 — Consultas de negocio y RPC de contexto (-300 a -800 ms más)

| # | Cambio | Impacto | Riesgo |
|---|---|---|---|
| ✅ 2.1 | Migración `public.auth_context()` (`security definer`, `search_path = ''`, `stable`) devolviendo `(gym_id, role)` en una sola RPC; `getAuthContext()` = `Promise.all([getUser(), rpc("auth_context")])`. | De 3 RPC/queries secuenciales a **1**; 1 solo RTT total de auth. | Medio: aplicar migración en Supabase, actualizar `src/types/database.ts` y grants. |
| ✅ 2.2 | RPC o `cache()` para el chrome del dashboard (nombre de gym + displayName) y compartirlo entre layout y `panel/page.tsx`; eliminar la duplicación de 3 queries. | -3 llamadas en `/panel`. | Bajo. |
| ✅ 2.3 | `/mi`: dedupe `students`/`profiles` del layout con `getMemberHomeData`, y aplanar las olas `routine_days`/`routine_exercises` y `workout_exercises`/`workout_sets` en una sola query con join o `in()`. | De ~32 llamadas / 14 rondas a ~15 / 5. | Medio. |
| ✅ 2.4 | `/panel`: reemplazar las 3 consultas solapadas de `payments` por una sola y mover la query final de `students` al `Promise.all`. | -4 llamadas y 1 ronda. | Bajo. |
| ✅ 2.5 | `/usuarios`: reemplazar `listUsers({ perPage: 1000 })` por una consulta paginada/filtrada o guardar `last_sign_in_at` en `profiles` vía trigger/webhook. | Evita llamada admin pesada en cada visita. | Medio. |
| ✅ 2.6 | Corregir `select("*")` y el escaneo global de `routine_days`/`routine_exercises` en `src/features/routines/queries.ts:23-28` (usar `count` o agregado con `eq`/`in`). | Menos transferencia y crecimiento lineal con el total de rutinas. | Bajo. |

### Fase 3 — Cliente, percepción e infraestructura

| # | Cambio | Impacto | Riesgo |
|---|---|---|---|
| ✅ 3.1 | `next/dynamic` para Recharts en `income-chart.tsx` y `import()` dinámico de `@supabase/ssr` en `exercise-media-upload.tsx:handleFile`. | -392 KB en `/panel`, -275 KB en `/ejercicios`. | Bajo. |
| ✅ 3.2 | `src/app/page.tsx`: resolver destino sin ciclo extra tras login (o redirigir directamente desde login según el rol). | Evita doble cascada post-login. | Bajo. |
| ✅ 3.3 | Reducir polling de `/api/access-pass` (20 s → 60 s o solo cuando el pase esté visible) y evitar `getUser()` del proxy en `/api/*`. | Menos carga de fondo. | Bajo. |
| ✅ 3.4 | `optimizePackageImports` en `next.config.ts` para `lucide-react`/`recharts`. | Menos JS inicial. | Bajo. |
| ⏳ 3.5 | En Vercel, región cercana (`gru1` São Paulo) para SSR. | Menos RTT usuario ↔ servidor. | Bajo. |
| ⏳ 3.6 | **Opcional / decisión de negocio:** Supabase hoy está en Oregón (~300–400 ms desde Argentina). Migrar/crear en `sa-east-1` (São Paulo) baja la latencia base a ~70–100 ms **por cada request**, multiplicando el efecto de las fases 1–2. | Mayor win estructural. | Alto: migración de proyecto, storage y credenciales; evaluar con el dominio propio. |

## 3. Verificación

- Benchmark de navegación autenticada (Playwright o `curl` con cookie de sesión) registrando **por ruta**: TTFB, tiempo total y cantidad de requests a `*.supabase.co`, antes y después de cada fase.
- Regresión tras cada fase: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `node scripts/audit-security.mjs` (17/17), `npm run db:verify` (tras Fase 2.1).
- Seguridad: `getUser()` permanece en `getAuthContext()` y Server Actions; `proxy.ts` mantiene `Cache-Control: private, no-store` y `X-Kinetic-Private`; `cache()` de React es estrictamente por request.
