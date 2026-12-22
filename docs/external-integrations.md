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

## Preparadas para etapas posteriores

- **Web Push (Etapa 6):** tabla `push_subscriptions` lista; requiere generar claves VAPID (`npx web-push generate-vapid-keys`) y configurar `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. iOS requiere PWA instalada (16.4+). No se envían notificaciones simuladas.
- **Mercado Pago (Etapa 5/7):** tabla `webhook_events` para idempotencia y campos `provider` / `external_reference` en `payments`. Requiere `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_SECRET` y verificación criptográfica del webhook antes de marcar un pago como `confirmed`. Hasta entonces solo se admiten pagos manuales confirmados por un administrador.
- **PWA (Etapa 6):** requiere dominio HTTPS, íconos PNG (192/512/maskable) y splash. `manifest.ts` y `public/sw.js` se incorporan en esa etapa.

## Configuración de Auth

- `enable_signup = false` en `supabase/config.toml` y en el proyecto remoto.
- Redirect URLs permitidas: `NEXT_PUBLIC_APP_URL/auth/callback` (y variantes de desarrollo).
- Para producción: habilitar confirmación de email, rotación de refresh tokens y protección anti-abuso de Supabase Auth.
