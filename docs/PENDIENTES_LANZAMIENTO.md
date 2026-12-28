# Pendientes / memo de lanzamiento

Actualizado: 2026-12-28

## Hecho (confirmado por el usuario)
- [x] Fix auth de invitaciones/reenvíos commiteado localmente (`39db615`: enlaces válidos desde cualquier dispositivo).
- [x] Contraseña del super admin ya rotada (no usar la temporal `admin1234`).
- [x] Puesta en marcha inicial: usuarios y turnos ya cargados.

## Pendiente inmediato
- [ ] **Subir el commit pendiente a GitHub**: `git push origin main` falla con `Permission denied` para `mpagano07` sobre `paganoprofenticx-ops/gym-platform`. Hacer push con una cuenta/credencial con acceso al repo.

## Deploy / dominio (pendiente hasta nuevo aviso)
- [ ] Configurar deploy en **Vercel** y usar la URL gratuita `*.vercel.app` mientras no haya dominio propio.
- [ ] Definir `NEXT_PUBLIC_APP_URL` con la URL real de Vercel (producción).
- [ ] En Supabase → Authentication → URL Configuration: `Site URL` = URL de Vercel y agregar Redirect URLs (`/api/auth/callback/**`, etc.).
- [ ] Cuando haya dominio propio, reemplazar la URL de Vercel por el dominio definitivo en Vercel, envs y Supabase.

## Pagos (pendiente funcional/operativo)
- [ ] **Mercado Pago**: configurar credenciales reales (`MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`) y webhook `https://<url>/api/webhooks/mercadopago` (topic `payment`) cuando se quiera cobrar online.
- [ ] **Agregar opción de pago “ya pagado en efectivo / transferencia / otro”** en el flujo de cobro/membresía. Hoy el negocio maneja transferencias y efectivo; no todo pasa por Mercado Pago. (Definir UX: registrar pago manual confirmado con método/nota, sin pasar por checkout.)

## Operación / seguridad (según checklist)
- [ ] Configurar SMTP en Supabase para invitaciones/recuperación/magic links (las plantillas pueden quedar por defecto; el fix soporta `{{ .ConfirmationURL }}`).
- [ ] Generar VAPID nuevos para producción (`npm run vapid:generate`) y cargar `VAPID_PUBLIC_KEY/PRIVATE_KEY/SUBJECT`.
- [ ] Revisar MFA para admins, `enable_signup=false`, único super_admin.
- [ ] Backups/PITR + alertas en Supabase; revisar cron `refresh-membership-statuses`; revisar bucket `exercise-media`.

## Nota
- El dominio queda **en pausa hasta nuevo aviso**; no bloquear el deploy de Vercel por esto.
