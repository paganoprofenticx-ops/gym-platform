# Matriz de Cumplimiento ISO 9001:2015 · KINETIC

| Campo | Valor |
|---|---|
| Código | ISO-KIN-MC-08 |
| Versión | 1.0 |
| Vigencia | 2027-01-01 |

Estado: **Implementado** (control y evidencia verificable en el repositorio) · **Registro operativo pendiente** (procedimiento definido que requiere ejecución documentada por el titular antes de una auditoría de certificación).

| Cláusula | Requisito | Implementación / evidencia | Estado |
|---|---|---|---|
| 4.1–4.2 | Contexto y partes interesadas | `00-MANUAL_CALIDAD.md` §2 | Implementado |
| 4.3 | Alcance del SGC | `00-MANUAL_CALIDAD.md` §1 | Implementado |
| 4.4 | SGC y sus procesos | `02-MATRIZ_PROCESOS.md` | Implementado |
| 5.1–5.2 | Liderazgo y política | `00-MANUAL_CALIDAD.md` §3, `01-POLITICA_Y_OBJETIVOS.md` | Implementado (aprobación formal: registro operativo) |
| 5.3 | Roles, responsabilidades y autoridades | RACI en `00-MANUAL_CALIDAD.md` §3; roles en `docs/permissions.md` | Implementado |
| 6.1 | Riesgos y oportunidades | `04-REGISTRO_RIESGOS.md` | Implementado |
| 6.2 | Objetivos de calidad y planes | `01-POLITICA_Y_OBJETIVOS.md` (O1–O8) | Implementado (medición mensual: registro operativo) |
| 6.3 | Planificación de cambios | Commits en Git, `docs/LAUNCH_CHECKLIST.md`, `03-CONTROL_DOCUMENTOS_Y_REGISTROS.md` | Implementado |
| 7.1 | Recursos e infraestructura | Vercel + Supabase, `docs/LOCAL_SETUP.md`, `docs/LAUNCH_CHECKLIST.md` | Implementado |
| 7.1.6 | Control de procesos externos | `docs/legal/REGISTRO_TRATAMIENTOS.md`, `docs/legal/CONFIGURACION_LEGAL.md` | Parcial (DPA firmados: registro operativo) |
| 7.2–7.3 | Competencia, concienciación y comunicación | `00-MANUAL_CALIDAD.md` §4, `/legal/*`, `docs/LAUNCH_CHECKLIST.md` | Parcial (actas de capacitación: registro operativo) |
| 7.4 | Comunicación | Canales internos + `/legal/*` + notificaciones | Implementado |
| 7.5 | Información documentada | `03-CONTROL_DOCUMENTOS_Y_REGISTROS.md`, `src/lib/legal/content.ts`, Git | Implementado |
| 8.1 | Planificación y control operacional | `02-MATRIZ_PROCESOS.md` | Implementado |
| 8.2 | Requisitos de clientes y legales | `src/lib/legal/content.ts`, `legal_consents`, `data_subject_requests`, `/legal/*` | Implementado |
| 8.3 | Diseño y desarrollo de software | `src/features/*`, Zod, guardias, migraciones SQL, `npm test`, smokes/E2E | Implementado |
| 8.4 | Control de proveedores externos | `/legal/licencias`, `REGISTRO_TRATAMIENTOS.md`, `audit-compliance.mjs` | Parcial (evaluación/DPA documentados: registro operativo) |
| 8.5.1 | Control de producción y liberación | `scripts/audit-security.mjs`, `audit-compliance.mjs`, `check-readiness.mjs`, CI de verificación | Implementado |
| 8.5.2 | Identificación y trazabilidad | `audit_logs` append-only, `legal_consents`, Git | Implementado |
| 8.5.3 | Protección de datos del cliente | RLS, CSP, cifrado TLS/HSTS, `/legal/privacidad`, `data_subject_requests` | Implementado |
| 8.5.4 | Prevención de errores humanos | Validación Zod, confirmaciones UI, permisos en servidor, MFA recomendado | Parcial (MFA operativo: registro operativo) |
| 8.5.5–8.5.6 | Revalidación y control de cambios | `npm run typecheck/lint/test/build`, migraciones versionadas | Implementado |
| 8.6 | Liberación | `docs/LAUNCH_CHECKLIST.md`, `scripts/check-readiness.mjs` | Implementado |
| 8.7 | Control de salidas no conformes | Bloqueo de release ante fallo de auditorías; `07-ACCIONES_CORRECTIVAS.md` | Implementado |
| 9.1 | Monitoreo, medición, análisis y evaluación | KPIs O1–O8, logs, `audit-security.mjs`, `audit-compliance.mjs` | Parcial (recolección mensual: registro operativo) |
| 9.1.2 | Satisfacción del cliente | `/auditoria` (solicitudes), canal de contacto legal | Parcial (encuestas/indicador: registro operativo) |
| 9.2 | Auditoría interna | `05-AUDITORIA_INTERNA.md` | Procedimiento implementado (ejecución anual: registro operativo) |
| 9.3 | Revisión de la dirección | `06-REVISION_DIRECCION.md` | Procedimiento implementado (acta: registro operativo) |
| 10.1–10.2 | No conformidad y acción correctiva | `07-ACCIONES_CORRECTIVAS.md`, `docs/legal/PLAN_RESPUESTA_BRECHAS.md` | Procedimiento implementado (registros reales: registro operativo) |
| 10.3 | Mejora continua | `04-REGISTRO_RIESGOS.md`, `01-POLITICA_Y_OBJETIVOS.md`, revisiones | Implementado |

**Nota de honestidad documental:** la automatización verifica controles técnicos, no sustituye la ejecución de auditorías, revisiones de dirección, capacitaciones ni la firma de DPAs. Esos registros operativos deben completarse con fechas, personas y evidencia reales si se solicita certificación formal.
