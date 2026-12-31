# Pendientes / memo de lanzamiento

Actualizado: 2026-12-28

## Hecho (confirmado por el usuario)
- [x] Fix auth de invitaciones/reenvíos commiteado localmente (`39db615`: enlaces válidos desde cualquier dispositivo).
- [x] Contraseña del super admin ya rotada (no usar la temporal `admin1234`).
- [x] Puesta en marcha inicial: usuarios y turnos ya cargados.

## Pendiente inmediato
- [ ] **Subir el commit pendiente a GitHub**: `git push origin main` falla con `Permission denied` para `mpagano07` sobre `paganoprofenticx-ops/gym-platform`. Hacer push con una cuenta/credencial con acceso al repo.

## Deploy / dominio
- [x] Deploy en **Vercel**: `https://gym-platform-omega.vercel.app`.
- [ ] Definir `NEXT_PUBLIC_APP_URL=https://gym-platform-omega.vercel.app` (o `APP_URL`, variable sensible) en Vercel. El código ya resuelve el origen desde `VERCEL_PROJECT_PRODUCTION_URL`/request, pero conviene fijarlo explícitamente.
- [ ] **Crítico para los correos de invitación**: en Supabase → Authentication → URL Configuration definir `Site URL` = `https://gym-platform-omega.vercel.app` y agregar `https://gym-platform-omega.vercel.app/**` a **Redirect URLs**. Si falta, GoTrue descarta el `redirectTo` y cae a `http://localhost:3000/reset-password`.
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
