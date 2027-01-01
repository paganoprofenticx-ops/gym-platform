# KINETIC · Checklist de lanzamiento (Etapa 7)

Estado verificado contra el proyecto Supabase remoto `tfgrwfxxhtrnpozknszw` y Chromium real (`playwright-core`).

## Verificaciones automatizadas (ejecutadas)

| Comando | Resultado |
|---|---|
| `npm run typecheck` | OK (TS strict) |
| `npm run lint` | OK (0 errores, 0 warnings) |
| `npm test` | 89/89 tests (20 archivos) |
| `npm run build` | OK (27 rutas, proxy activo) |
| `npm run db:verify` | OK (esquema, RLS, funciones, buckets, grants) |
| `node scripts/smoke-stage3.mjs` | 27/27 |
| `node scripts/smoke-super-admin.mjs` | 9/9 |
| `node scripts/smoke-gym-owner.mjs` | 10/10 |
| `node scripts/smoke-stage4.mjs` | 15/15 |
| `node scripts/smoke-stage5.mjs` | 27/27 |
| `node scripts/smoke-stage6.mjs` | 23/23 |
| `node scripts/smoke-turnos.mjs` | 19/19 |
| `node scripts/e2e-stage7.mjs` | 19/19 (Chromium headless, desktop + móvil; barra inferior de `/mi`, magic link y callback `token_hash`) |
| `node scripts/smoke-profile.mjs` | 19/19 (perfil self-service, saludo nominal, textos y RLS) |
| `node scripts/audit-security.mjs` | 15/15 |
| `npm run legal:check` | avisos de licencias al día |
| `node scripts/audit-compliance.mjs` | legal + ISO 9001 (activo solo si hay servidor para la auditoría en vivo) |
| `node scripts/check-readiness.mjs` | diagnóstico sin secretos |

Todos los scripts de humo y E2E crean datos efímeros y limpian la BD remota al finalizar (`gyms=1`, `alumnos=0`, `sesiones=0`, `bookings=0`, `push=0`, `media=0`, y el conteo de `training_slots`/`trainers`/`profiles` vuelve a su valor base, preservando los horarios y fichas creados manualmente).

## Configuración manual pendiente (no se puede automatizar de forma segura)

1. **Dominio + HTTPS + URL pública**
   - Exponer la app detrás de HTTPS (Vercel, Cloud Run o similar). Sin HTTPS no funcionan PWA instalable, cámara del escáner QR (`getUserMedia`) ni Web Push.
   - Definir `NEXT_PUBLIC_APP_URL=https://tu-dominio.com` en el entorno de producción y en `.env.local` de despliegue.
   - En Supabase → **Authentication → URL Configuration**: `Site URL` = `https://tu-dominio.com` y agregar `https://tu-dominio.com/**`, `https://tu-dominio.com/api/auth/callback/**` a **Redirect URLs**.

2. **Mercado Pago (Checkout Pro real)**
   - Crear/application de credenciales de producción en Mercado Pago y cargar `MERCADOPAGO_ACCESS_TOKEN` (solo servidor) y `MERCADOPAGO_WEBHOOK_SECRET` (secreto para validar `x-signature`).
   - En Mercado Pago → **Webhooks**, configurar la URL `https://tu-dominio.com/api/webhooks/mercadopago` para el topic **Payment**.
   - Verificar que `NEXT_PUBLIC_APP_URL` coincida con el dominio configurado, porque la preferencia de pago usa `back_url`, `success_url`, `pending_url` y `failure_url`.
   - Sin estas variables el checkout muestra un mensaje explícito y `/api/webhooks/mercadopago` responde `503`; nunca se simulan cobros.

3. **Web Push en producción**
   - Generar un par VAPID nuevo para producción (no reutilizar las claves locales de desarrollo): `npm run vapid:generate`.
   - Cargar `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` (`mailto:...` válido) en el entorno del servidor.
   - iOS requiere la PWA instalada en pantalla de inicio (16.4+).

4. **SMTP y plantillas de correo en Supabase**
   - Configurar un proveedor SMTP en Supabase → **Project Settings → Auth → SMTP Settings** para que lleguen invitaciones, magic links y recuperación de contraseña.
   - En **Authentication → Templates** se recomienda reemplazar el link de las 3 plantillas por `token_hash` (funciona en cualquier navegador/dispositivo, sin estado PKCE):
     - **Invite user**: `<a href="{{ .SiteURL }}/api/auth/callback?token_hash={{ .TokenHash }}&type=invite&next=/reset-password">Aceptar invitación</a>`
     - **Recovery**: `<a href="{{ .SiteURL }}/api/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">Definir nueva contraseña</a>`
     - **Magic Link**: `<a href="{{ .SiteURL }}/api/auth/callback?token_hash={{ .TokenHash }}&type=magiclink&next=/">Ingresar a KINETIC</a>`
   - Si se deja la plantilla por defecto `{{ .ConfirmationURL }}`, los correos generados por la app (invitaciones y recuperaciones) se envían sin PKCE y `/api/auth/hash-callback` consume los tokens del fragmento `#access_token`, por lo que también funcionan al abrirse desde otro dispositivo.
   - `Site URL` debe ser exactamente el origen de la app (punto 1); el callback valida el origen y la ruta `next`.
   - Con esto, la invitación abre directamente «Definí tu contraseña» en un solo clic, y `/login` ofrece además «Enviarme un enlace de acceso (sin contraseña)» (`shouldCreateUser: false`, sin registro público).
   - El alta directa del dueño desde `/gimnasios` no depende de SMTP, pero las invitaciones y magic links sí.

5. **Seguridad de cuentas**
   - Rotar la contraseña temporal `admin1234` del super administrador por una contraseña larga y única antes de exponer la app.
   - Activar **MFA** en Supabase Auth para el super administrador y los administradores de gimnasios.
   - Revisar que `enable_signup` siga en `false` (alta pública desactivada) y que solo exista un `super_admin` conocido.

6. **Operación y respaldo**
   - Habilitar backups automáticos / PITR en Supabase y configurar alertas de errores y uso de base de datos.
   - Revisar el cron `refresh-membership-statuses` (`15 0 * * *`, `America/Argentina/Buenos_Aires`).
   - Verificar el bucket privado `exercise-media` y su política de retención/limpieza.

7. **Puesta en marcha del negocio**
   - Ingresar como admin del gimnasio **MOVE** y crear los horarios semanales en `/turnos` (día, hora, duración, cupo, modalidad `personalized`/`group`, entrenador y plan requerido opcional).
   - Comunicar a los alumnos que pueden ver horarios, cupos disponibles y reservar/cancelar desde la pestaña **Turnos** de `/mi`.
   - El personal gestiona reservas, asistencia y altas manuales desde **Agenda del día** en `/turnos`.

7b. **Corte mensual de membresías**
   - Aplicar `supabase/migrations/0026_billing_cutoff.sql` (columna `gyms.billing_cutoff_day`, default 5, y vigencia hasta el corte inclusive).
   - Configurar el día de corte por gimnasio desde `/membresias` («Día de corte» → «Guardar corte»). El alta posterior al corte prorratea el importe sugerido hasta el próximo corte; el admin puede ajustarlo antes de guardar.

8. **Cumplimiento legal obligatorio (antes de exponer la app)**
   - Aplicar `supabase/migrations/0025_legal_compliance.sql` (`legal_consents` y `data_subject_requests` con RLS).
   - Configurar `NEXT_PUBLIC_LEGAL_ENTITY_NAME`, `NEXT_PUBLIC_LEGAL_ENTITY_DETAILS` y `NEXT_PUBLIC_LEGAL_CONTACT_EMAIL` con datos reales y un correo de privacidad monitorizado (ver [docs/legal/CONFIGURACION_LEGAL.md](docs/legal/CONFIGURACION_LEGAL.md)).
   - Revisar y aprobar los textos de `/legal/terminos`, `/legal/privacidad`, `/legal/cookies` y `/legal/aviso-legal` con el asesor legal del gimnasio; si cambian finalidades o datos sensibles, incrementar `LEGAL_VERSION` en `src/lib/legal/content.ts`.
   - Aceptar y archivar los DPAs de Supabase, Vercel, Mercado Pago (si aplica) y SMTP; completar [ROPA](docs/legal/REGISTRO_TRATAMIENTOS.md) y [Plan de respuesta a brechas](docs/legal/PLAN_RESPUESTA_BRECHAS.md).
   - Establecer el procedimiento interno para responder `data_subject_requests` en ≤ 10 días hábiles (AAIP) y ejecutar `node scripts/audit-compliance.mjs` sin hallazgos.

9. **Registros operativos ISO 9001:2015 (para certificación formal)**
   - Completar y archivar actas de [revisión de dirección](docs/iso-9001/06-REVISION_DIRECCION.md), [auditorías internas](docs/iso-9001/05-AUDITORIA_INTERNA.md), capacitaciones y [acciones correctivas](docs/iso-9001/07-ACCIONES_CORRECTIVAS.md) con fechas y firmas reales; la matriz [cláusula 4–10](docs/iso-9001/08-MATRIZ_CUMPLIMIENTO_ISO9001.md) distingue los controles técnicos implementados de estos registros pendientes.

## Notas técnicas de la Etapa 7

- El E2E encontró y permitió corregir dos defectos reales: validación de selects vacíos en el formulario de turnos y superposición de la barra de navegación inferior móvil sobre el botón de reserva (`pb-28` en `/mi`).
- Se sincronizó `PAGE_CACHE_NAME` (`kinetic-pages-v8`) con `VERSION` en `public/sw.js` para que el logout borre efectivamente el HTML privado cacheado.
- Next.js 16 reemplaza `Vary` en respuestas RSC dinámicas; la protección efectiva contra caché compartida es `Cache-Control: private, no-store` más `X-Kinetic-Private: 1`, aplicados por `src/proxy.ts` y verificados por E2E.
- `npm run db:types` requiere Docker/Podman (`pg-meta`); se mantiene `src/types/database.ts` sincronizado manualmente hasta la migración `0026_billing_cutoff.sql` (agrega `gyms.billing_cutoff_day`, `legal_consents` y `data_subject_requests` con sus políticas RLS; `0020`–`0024` no modificaron columnas de tablas existentes salvo las documentadas en cada migración).
