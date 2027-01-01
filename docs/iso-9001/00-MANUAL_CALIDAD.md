# Manual de Calidad · KINETIC (ISO 9001:2015)

| Campo | Valor |
|---|---|
| Código | ISO-KIN-MC-00 |
| Versión | 1.0 |
| Vigencia | 2027-01-01 |
| Alcance | Diseño, desarrollo, despliegue y operación de la plataforma SaaS multi-tenant KINETIC |
| Aprobación | Dirección / titular del gimnasio (registro en `06-REVISION_DIRECCION.md`) |

## 1. Alcance y referencias

KINETIC es una plataforma web/PWA para la gestión de gimnasios (socios, membresías, pagos, asistencia QR, turnos, rutinas, ejercicios y auditoría) y el entrenamiento de sus alumnos (offline-first, progreso, mediciones y notificaciones push).

El Sistema de Gestión de Calidad (SGC) cubre los procesos de diseño y desarrollo de software (cláusula 8.3), entrega del servicio (8.5), control de proveedores externos (8.4), gestión de requisitos legales y de los clientes (8.2), evaluación del desempeño (9) y mejora continua (10). No se excluye ninguna cláusula de la norma; los requisitos que dependen de decisiones de negocio o registros operativos se identifican explícitamente como tales en `08-MATRIZ_CUMPLIMIENTO_ISO9001.md`.

Norma de referencia: **ISO 9001:2015**. Referencias complementarias: Ley 25.326 / 27.699, Ley 24.240, docs/legal/.

## 2. Contexto de la organización (cláusula 4)

**Partes interesadas y requisitos relevantes**

| Parte interesada | Requisitos | Canal / control |
|---|---|---|
| Gimnasios clientes (admin) | Aislamiento de su información, cobros exactos, disponibilidad, soporte | RLS multi-tenant, `apply_confirmed_payment`, `/auditoria`, canal de contacto |
| Alumnos | Acceso con membresía activa, rutinas, reserva de turnos, privacidad de datos sensibles | `/mi`, consentimiento expreso, derechos ARCO en perfil |
| Entrenadores | Gestión de rutinas y horarios asignados | Permisos por rol (`src/lib/auth/permissions.ts`) |
| Autoridades y reguladores | Cumplimiento de PDPL, defensa del consumidor, fiscalidad | `/legal/*`, `docs/legal/REGISTRO_TRATAMIENTOS.md` |
| Proveedores tecnológicos | Seguridad, disponibilidad, DPA | Supabase, Vercel, Mercado Pago, proveedores Web Push |

El análisis de riesgos y oportunidades se mantiene en `04-REGISTRO_RIESGOS.md` y se actualiza en cada revisión de dirección.

## 3. Liderazgo (cláusula 5)

La dirección define la `01-POLITICA_Y_OBJETIVOS.md`, asigna responsabilidades y recursos, promueve el enfoque a procesos y la mejora continua, y participa en la revisión periódica del SGC (`06-REVISION_DIRECCION.md`).

**Matriz de responsabilidades (RACI)**

| Proceso | Dirección / Titular | Desarrollo | Operación del gimnasio |
|---|---|---|---|
| Política y objetivos | A/R | C | I |
| Control documental | A | R | C |
| Desarrollo y release | I/A | R | C |
| Gestión de incidencias y CAPA | A | R | C |
| Atención de derechos y reclamos | A/R | C | R |
| Auditoría interna | A | R (independiente del autor) | I |
| Revisión de dirección | A/R | C | C |

A = Aprobación/Accountable · R = Ejecución/Responsible · C = Consultado · I = Informado.

## 4. Soporte (cláusula 7)

- **Competencia y concienciación:** el equipo técnico mantiene conocimiento de Next.js/React/TypeScript/Supabase, seguridad OWASP, SOLID y normativa de datos; los administradores reciben instrucción sobre manejo de datos sensibles, pagos y derechos del titular antes de habilitar cuentas (`docs/LAUNCH_CHECKLIST.md`).
- **Comunicación:** canales internos de cambios y releases (commits + documentos versionados) y canales externos (`/legal/*`, notificaciones in-app, correo de contacto).
- **Información documentada:** ver `03-CONTROL_DOCUMENTOS_Y_REGISTROS.md`. El código fuente, las migraciones SQL y los scripts de verificación son registros controlados mediante Git.

## 5. Operación (cláusula 8)

1. **Requisitos del cliente y legales:** levantamiento en `docs/architecture.md`, `docs/permissions.md`, `docs/PENDIENTES_LANZAMIENTO.md` y documentos legales; trazabilidad en `src/lib/legal/content.ts` y `LEGAL_VERSION`.
2. **Diseño y desarrollo (8.3):** arquitectura modular por features (`src/features/*`), validación Zod en fronteras, guardias de permisos en servidor, migraciones SQL versionadas, pruebas unitarias (`npm test`), smokes y E2E (`scripts/*`). Como regla: ningún cambio se libera sin `typecheck`, `lint`, `test`, `build` y auditorías.
3. **Control de proveedores externos (8.4):** inventario en `/legal/licencias` y `docs/legal/REGISTRO_TRATAMIENTOS.md`; evaluación previa de seguridad y DPA antes de incorporar un proveedor.
4. **Entrega y operación (8.5):** despliegue en Vercel con HTTPS/HSTS; backups/PITR en Supabase; control de acceso por roles y RLS; registro append-only de eventos sensibles en `audit_logs`.
5. **Control de salidas no conformes (8.7):** se bloquea el despliegue ante fallos de verificación y se documentan las correcciones en `07-ACCIONES_CORRECTIVAS.md`.

## 6. Evaluación del desempeño (cláusula 9)

- **Satisfacción del cliente:** incidencias, solicitudes de derechos (`data_subject_requests`), reclamos y feedback del gimnasio; medición definida en `01-POLITICA_Y_OBJETIVOS.md`.
- **Monitoreo y medición:** `scripts/audit-security.mjs`, `scripts/audit-compliance.mjs`, `scripts/check-readiness.mjs`, `npm test`, `npm run build`, alertas de infraestructura.
- **Auditoría interna:** programa y checklist en `05-AUDITORIA_INTERNA.md`.
- **Revisión de la dirección:** al menos una vez al año y tras incidentes S1, según `06-REVISION_DIRECCION.md`.

## 7. Mejora (cláusula 10)

Toda no conformidad (fallo de control, reclamo, incidente o hallazgo de auditoría) se registra y gestiona mediante acciones correctivas con análisis de causa raíz, responsable, plazo y verificación de eficacia (`07-ACCIONES_CORRECTIVAS.md`). Las mejoras preventivas y oportunidades se evalúan en `04-REGISTRO_RIESGOS.md` y en la revisión de dirección.

## 8. Aviso sobre registros operativos

Este SGC deja implementados la estructura, los controles técnicos automatizados y las plantillas controladas. Los registros que dependen de la ejecución humana por parte del titular (actas de revisión de dirección, auditorías internas realizadas, capacitaciones, resoluciones de reclamos y DPAs firmados) deben completarse y archivarse para acreditar la certificación ante un organismo de certificación. Este documento no sustituye una auditoría de certificación externa.
