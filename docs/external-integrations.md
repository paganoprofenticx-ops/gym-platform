# Integraciones externas y credenciales

No se inventan credenciales ni se simula el funcionamiento de servicios externos.

## Requeridas para Etapa 2

| Variable | Origen | Uso |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Dashboard / CLI | Cliente y servidor |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Dashboard / CLI | Cliente y servidor (RLS activa) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Dashboard / CLI | **Solo servidor**: invitaciones, auditoría, webhooks |
| `SUPABASE_DB_URL` | Supabase / CLI | Migraciones y generación de tipos |
| `NEXT_PUBLIC_APP_URL` | Dominio del despliegue | Redirects de Auth y callback |

## Etapa 6 — Web Push, PWA y Storage

| Variable | Origen | Uso |
|---|---|---|
| `VAPID_PUBLIC_KEY` | `npm run vapid:generate` (`web-push`) | Clave pública expuesta al cliente para `pushManager.subscribe` |
| `VAPID_PRIVATE_KEY` | `npm run vapid:generate` | **Solo servidor:** firma JWT VAPID en `src/lib/push/deliver.ts` |
| `VAPID_SUBJECT` | `mailto:` o `https://` de contacto | **Solo servidor:** identificación del remitente VAPID |

- **Web Push real:** sin las tres variables VAPID no se muestra el botón de activación en **Avisos** (`/mi`) y no se simulan envíos. Con credenciales, `/api/push/subscribe` y `/api/push/unsubscribe` registran/borran el endpoint del dispositivo en `push_subscriptions` (RLS: solo el propio usuario; admin solo lectura del tenant). `publishRoutineAction` y `refreshMembershipStatusesAction` entregan el push con `web-push`; respuestas 404/410 eliminan la suscripción caída. iOS 16.4+ requiere tener la PWA instalada.
- **PWA:** `manifest.ts`, `public/sw.js`, `public/offline.html` e íconos/splash PNG en `public/icons/` (`npm run icons:generate`, fuente `public/icons/icon.svg`). Requiere HTTPS (o `localhost`) para registrar el Service Worker. Solo se cachea HTML privado marcado con `X-Kinetic-Private: 1` y la caché se limpia al cerrar sesión o abrir `/login`.

## Etapa 5 — Mercado Pago

El checkout de alumnos fue retirado: los pagos se hacen en el local y los registra el admin manualmente. El webhook en `/api/webhooks/mercadopago` se conserva para cobros online preexistentes y requiere `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_SECRET` (solo servidor). Valida `x-signature` (HMAC-SHA256 sobre `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` con tolerancia de 10 min), registra el evento en `webhook_events` para idempotencia, consulta `GET /v1/payments/{id}` y solo confirma pagos `approved` con `external_reference`, importe y moneda coincidentes. Sin credenciales el endpoint responde `503`: nunca se simulan cobros.

## Configuración de Auth

- `enable_signup = false` en `supabase/config.toml` y en el proyecto remoto.
- Redirect URLs permitidas: `NEXT_PUBLIC_APP_URL/auth/callback` (y variantes de desarrollo).
- Para producción: habilitar confirmación de email, rotación de refresh tokens y protección anti-abuso de Supabase Auth.
