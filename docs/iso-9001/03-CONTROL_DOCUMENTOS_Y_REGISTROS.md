# Control de Documentos y Registros · KINETIC

| Campo | Valor |
|---|---|
| Código | ISO-KIN-CD-03 |
| Versión | 1.0 |
| Vigencia | 2027-01-01 |

## 1. Documentos controlados

Se controlan: manual de calidad, política y objetivos, matriz de procesos, registro de riesgos, procedimientos de auditoría/revisión/CAPA, documentos legales (`src/lib/legal/content.ts`), documentación técnica (`docs/*.md`), migraciones SQL y avisos de licencias generados (`docs/legal/TERCEROS_LICENCIAS.md`).

**Codificación:** `ISO-KIN-<TIPO>-<NN>` · **Versión:** `MAJOR.MINOR` · **Vigencia:** `AAAA-MM-DD`. Cambios en finalidades, datos sensibles o requisitos legales incrementan `MAJOR`; correcciones editoriales incrementan `MINOR`.

**Estados:** `Borrador` (no aplicable) · `Vigente` (aplicable) · `Obsoleto` (archivado, nunca destruido dentro del plazo de retención).

**Aprobación y cambios:** todo documento se edita mediante commit en Git con mensaje descriptivo; la dirección aprueba los documentos del SGC y los documentos legales antes de su vigencia. El historial Git constituye la evidencia de revisión y aprobación. Los archivos generados (`notices.generated.ts`, `TERCEROS_LICENCIAS.md`) se regeneran con `npm run legal:notices` y se verifican con `npm run legal:check` para impedir desincronización con `package.json`.

**Acceso y protección:** el repositorio requiere autenticación y control de ramas; los documentos públicos se publican en `/legal/*` y el resto se mantiene en `docs/`.

## 2. Registros (evidencias)

| Registro | Ubicación | Responsable | Retención | Control |
|---|---|---|---|---|
| Aceptación de términos y privacidad (por versión) | `public.legal_consents` | Sistema | 24 meses o relación + plazo legal | RLS own/admin, sin IP (minimización), auditable |
| Solicitudes de derechos ARCO / portabilidad | `public.data_subject_requests`, `/auditoria` | Dirección | 24 meses | RLS own/admin, plazo 10 días hábiles |
| Trazabilidad de operaciones sensibles | `public.audit_logs` | Sistema | 24 meses | Append-only (`prevent_audit_mutation`), inmutable |
| Asistencia y control de acceso | `public.attendance_logs` | Gimnasio | Relación + 12 meses | RLS por rol y gimnasio |
| Pagos y membresías | `public.payments`, `public.memberships` | Admin | 10 años (fiscal/contables) | RPC atómica e idempotente, webhook HMAC |
| Verificaciones de calidad | Salida de `npm test`, `audit-security.mjs`, `audit-compliance.mjs`, `check-readiness.mjs` | Desarrollo | 24 meses | Scripts reproducibles y versionados |
| Auditorías internas y revisiones de dirección | `docs/iso-9001/05`, `06` | Dirección | 3 años | Actas fechadas y firmadas |
| No conformidades y CAPA | `docs/iso-9001/07` | Dirección | 3 años | Seguimiento hasta verificación de eficacia |
| Inventario de licencias | `docs/legal/TERCEROS_LICENCIAS.md`, `/legal/licencias` | Desarrollo | Vigencia del producto | Generado desde `package.json`, verificado en CI |

## 3. Registros electrónicos

Los registros generados por la plataforma son electrónicos y se conservan con marca de tiempo, identificador de usuario y trazabilidad de cambios. `audit_logs` es append-only por trigger PostgreSQL; `legal_consents` y `data_subject_requests` se registran desde Server Actions autenticadas con control de tasa y se reflejan en `audit_logs`. La integridad depende además de los backups/PITR configurados en Supabase (`docs/LAUNCH_CHECKLIST.md`, punto 6).

## 4. Baja y archivo

Al finalizar el plazo de retención, los registros se eliminan o anonimizan conforme a la Política de Privacidad, respetando las obligaciones fiscales y la resolución de cualquier solicitud de supresión pendiente. Nunca se alteran registros de auditoría para ocultar incidentes.
