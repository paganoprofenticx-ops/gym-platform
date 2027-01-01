# Registro de Riesgos y Oportunidades · KINETIC

| Campo | Valor |
|---|---|
| Código | ISO-KIN-RR-04 |
| Versión | 1.0 |
| Vigencia | 2027-01-01 |

Probabilidad e impacto: B / M / A. Riesgo residual calculado tras aplicar los controles implementados. Revisar al menos semestralmente y tras cualquier incidente S1/S2 (cláusulas 6.1 y 10.2 ISO 9001:2015).

| ID | Riesgo | P | I | Controles implementados | Residual | Responsable | Oportunidad / acción |
|---|---|---|---|---|---|---|---|
| R01 | Fuga de datos entre gimnasios (multi-tenant) | B | A | RLS por `gym_id` + FK compuestas + `SECURITY DEFINER` con `search_path=''` + `auth_context()` en servidor (`supabase/migrations/0004_rls.sql`, `0021_auth_context.sql`) | B | Desarrollo | Smoke real de RLS positiva/negativa por rol |
| R02 | Exposición de datos sensibles de salud/entrenamiento sin base legal | B | A | `LEGAL_VERSION`, consentimiento expreso en `legal_consents`, banner de aceptación, `data_subject_requests`, `/legal/privacidad` | B | Dirección | Auditoría mensual de consentimientos vigentes |
| R03 | Cobro o activación de membresía incorrecta / duplicada | B | A | RPC `apply_confirmed_payment` atómica e idempotente, `webhook_events`, verificación HMAC y consulta a API de Mercado Pago, sin simulaciones | B | Dirección | Conciliación mensual de `payments` |
| R04 | Sobrecupo concurrente en reservas de turnos | B | M | `book_training_slot` con `pg_advisory_xact_lock`, unicidad parcial, validación de membresía y plan (`0019_training_slots.sql`) | B | Desarrollo | Monitoreo de `42501`/`23505` |
| R05 | Suplantación de pase QR o token manipulado | B | A | HMAC con expiración corta (`src/lib/attendance/token.ts`), validación en servidor antes de escribir `attendance_logs`, `withTimeout` | B | Desarrollo | Rotación periódica del secreto |
| R06 | Abuso de endpoints / inundación de auditoría | M | M | Rate limiting sliding-window, `withTimeout`, `AppError` sin detalles internos, límites de payload | B | Desarrollo | Rate limit en todos los callbacks de auth (incluido `hash-callback`) |
| R07 | Fuga de HTML privado por caché compartida (PWA/CDN) | B | A | `Cache-Control: private, no-store`, `X-Kinetic-Private: 1`, SW descarta `/api/` y borra caché en logout, `Vary: Cookie` | B | Desarrollo | `scripts/e2e-stage7.mjs` verifica cabeceras |
| R08 | Incumplimiento legal por falta de información o licencias de terceros | M | A | `/legal/*`, inventario generado de licencias, DPA checklist, registro de tratamientos | B | Dirección | `scripts/audit-compliance.mjs` y revisión anual |
| R09 | Pérdida de datos por fallo de infraestructura | B | A | Backups automáticos / PITR en Supabase, migraciones versionadas en Git, exportación portátil del titular | B | Dirección | Verificar restauración periódicamente |
| R10 | Cuenta administrativa comprometida | B | A | Sin registro público (`enable_signup=false`), alta por invitación, protección del último admin, MFA recomendado en checklist | M | Dirección | Exigir MFA antes de producción (abierto en checklist) |
| R11 | Dependencia de un proveedor (lock-in / caída) | M | M | Inventario de proveedores y DPA, abstracción de clientes Supabase en `src/lib/supabase/*`, exportación JSON | M | Dirección | Evaluar alternativas en revisión de dirección |
| R12 | Regresión funcional en un despliegue | M | M | TypeScript strict, ESLint, 75+ tests unitarios, smokes reales y E2E Chromium, `scripts/check-readiness.mjs` | B | Desarrollo | Ampliar cobertura E2E de nuevos módulos |
