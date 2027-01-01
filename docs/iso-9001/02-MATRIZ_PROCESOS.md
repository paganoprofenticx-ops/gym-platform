# Mapa y Matriz de Procesos · KINETIC

| Campo | Valor |
|---|---|
| Código | ISO-KIN-MP-02 |
| Versión | 1.0 |
| Vigencia | 2027-01-01 |

## Cadena de valor

`Requisitos y contexto` → `Diseño y desarrollo` → `Verificación y liberación` → `Entrega y operación (multi-tenant)` → `Soporte y derechos` → `Medición, auditoría y mejora`

## Procesos

| ID | Proceso | Entradas | Salidas | Controles clave | KPI | Cláusulas ISO |
|---|---|---|---|---|---|---|
| P1 | Contexto, requisitos legales y contractuales | Leyes aplicables, contrato con el gimnasio, necesidades de alumnos | Documentos legales versionados, `docs/legal/REGISTRO_TRATAMIENTOS.md`, `LEGAL_VERSION` | `src/lib/legal/content.ts`, `/legal/*`, `scripts/audit-compliance.mjs` | O3 | 4, 5.2, 8.2 |
| P2 | Diseño y arquitectura | Requisitos funcionales, seguridad, RLS, rendimiento | Diseño en `docs/architecture.md`, modelo en `docs/data-model.md`, migraciones SQL | Revisión de permisos (`docs/permissions.md`), amenazas (`04-REGISTRO_RIESGOS.md`) | O2 | 8.3.1–8.3.3 |
| P3 | Desarrollo de software | Diseño, estándares SOLID / clean code, Zod | Código en `src/features/*`, `src/lib/*`, componentes UI | ESLint estricto, TypeScript strict, guardias de servidor, `withTimeout`, `AppError` | O2 | 8.3.2, 8.3.4 |
| P4 | Verificación y liberación | Cambios en Git | Release verificado | `npm run typecheck`, `lint`, `test`, `build`, `scripts/audit-security.mjs`, `scripts/audit-compliance.mjs`, smokes y E2E | O2, O8 | 8.3.5, 8.5.1, 8.7 |
| P5 | Gestión de proveedores externos | Necesidad de infraestructura, pagos, push, fuentes | DPA archivados, inventario en `/legal/licencias` | `docs/legal/CONFIGURACION_LEGAL.md`, `REGISTRO_TRATAMIENTOS.md` | O3 | 8.4 |
| P6 | Operación multi-tenant y soporte | Usuarios invitados, rutinas, turnos, cobros | Servicio entregado, `audit_logs`, `attendance_logs`, `payments` | RLS por `gym_id`, `SECURITY DEFINER` con `search_path=''`, roles, webhook HMAC e idempotencia | O1, O6 | 8.5, 8.6 |
| P7 | Gestión de datos personales y derechos | Solicitudes ARCO, consentimientos, bajas | Exportaciones JSON, consentimientos registrados, solicitudes resueltas | `legal_consents`, `data_subject_requests`, `/legal/privacidad`, `/perfil` | O4, O5 | 8.2, 8.5.3 |
| P8 | Medición, auditoría y mejora | KPIs, incidentes, hallazgos, reclamos | Informes de auditoría, revisión de dirección, CAPA | `05-AUDITORIA_INTERNA.md`, `06-REVISION_DIRECCION.md`, `07-ACCIONES_CORRECTIVAS.md` | O7 | 9, 10 |

## Interfaz entre procesos

Cada cambio en producción debe atravesar P3 → P4 con evidencia de verificación; todo cambio que modifique tratamiento de datos o finalidades debe pasar además por P1 (actualizar documentos legales y, si corresponde, incrementar `LEGAL_VERSION` para requerir nueva aceptación).
