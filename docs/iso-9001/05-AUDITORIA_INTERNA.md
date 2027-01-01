# Programa y Checklist de Auditoría Interna · KINETIC

| Campo | Valor |
|---|---|
| Código | ISO-KIN-AI-05 |
| Versión | 1.0 |
| Vigencia | 2027-01-01 |

## 1. Programa

- **Frecuencia:** al menos una auditoría interna anual, más una auditoría extraordinaria tras incidente S1 o cambio sustancial de arquitectura/proveedor.
- **Independencia:** el auditor no debe ser el autor directo del código o proceso auditado; puede ser un miembro del equipo de otro módulo o un auditor externo.
- **Criterios:** ISO 9001:2015, documentación del SGC, documentos legales y controles de seguridad definidos en el repositorio.
- **Ejecución:** revisar evidencia objetiva (salida de comandos, registros en BD, capturas o actas), registrar hallazgos como `Conforme`, `Observación` o `No conformidad` y abrir CAPA en `07-ACCIONES_CORRECTIVAS.md`.
- **Registro:** completar el acta de la sección 3 y archivar por 3 años.

## 2. Checklist de auditoría (mapeo a evidencia verificable)

| # | Cláusula | Pregunta | Evidencia / comando | Resultado |
|---|---|---|---|---|
| 1 | 4–5 | ¿Están definidos alcance, partes interesadas, política y objetivos? | `00-MANUAL_CALIDAD.md`, `01-POLITICA_Y_OBJETIVOS.md` | ☐ |
| 2 | 6.1 | ¿Está actualizado el registro de riesgos y oportunidades? | `04-REGISTRO_RIESGOS.md` | ☐ |
| 3 | 7.1.6 / 7.5 | ¿Están controlados documentos y registros con versión y retención? | `03-CONTROL_DOCUMENTOS_Y_REGISTROS.md`, historial Git | ☐ |
| 4 | 7.2 / 7.3 | ¿El personal y los admins fueron capacitados en privacidad y seguridad? | Actas de capacitación (registro operativo) | ☐ |
| 5 | 8.2 / 8.5.3 | ¿Se informan requisitos legales y se gestionan reclamos y derechos? | `/legal/*`, `data_subject_requests`, plazo ≤ 10 días hábiles | ☐ |
| 6 | 8.3 | ¿El diseño y desarrollo aplican validación, permisos y pruebas? | `src/lib/validation/*`, `src/lib/auth/*`, `npm test` | ☐ |
| 7 | 8.4 | ¿Cada proveedor tiene evaluación y DPA archivado? | `docs/legal/REGISTRO_TRATAMIENTOS.md`, `CONFIGURACION_LEGAL.md` | ☐ |
| 8 | 8.5.1 / 8.7 | ¿Toda liberación pasa verificaciones y se bloquean salidas no conformes? | `npm run typecheck && npm run lint && npm test && npm run build` | ☐ |
| 9 | 8.5.2 / 9.1 | ¿Se registran cambios e incidentes y se mide satisfacción/KPIs? | `audit_logs`, `01-POLITICA_Y_OBJETIVOS.md`, `/auditoria` | ☐ |
| 10 | Anexo A / seguridad | ¿RLS, CSP, secretos, rate limit, timeouts y headers están activos? | `node scripts/audit-security.mjs` (todos los controles OK) | ☐ |
| 11 | Legal + licencias | ¿Documentos legales, consentimientos y licencias están al día? | `node scripts/audit-compliance.mjs`, `npm run legal:check` | ☐ |
| 12 | 9.2 / 9.3 / 10 | ¿Se ejecutaron revisión de dirección y acciones correctivas? | `06-REVISION_DIRECCION.md`, `07-ACCIONES_CORRECTIVAS.md` | ☐ |

## 3. Acta de auditoría interna (template)

| Campo | Registro |
|---|---|
| Fecha | [completar] |
| Auditor | [completar · independiente del proceso auditado] |
| Alcance | [completar: procesos P1–P8 / cláusulas] |
| Evidencia revisada | [adjuntar salidas de comandos y registros] |
| Hallazgos / no conformidades | [referencias a `07-ACCIONES_CORRECTIVAS.md`] |
| Observaciones / oportunidades | [completar] |
| Conclusión | ☐ Conforme ☐ Conforme con observaciones ☐ No conforme |
| Firma auditor y dirección | [completar] |
