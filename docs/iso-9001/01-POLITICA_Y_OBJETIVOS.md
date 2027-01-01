# Política de Calidad y Objetivos Medibles · KINETIC

| Campo | Valor |
|---|---|
| Código | ISO-KIN-PC-01 |
| Versión | 1.0 |
| Vigencia | 2027-01-01 |

## Política de Calidad

> En KINETIC diseñamos y operamos una plataforma segura, trazable y fácil de usar para que cada gimnasio gestione sus socios, cobros y entrenamientos con confianza. Cumplimos los requisitos legales y contractuales, protegemos los datos personales —en especial los datos sensibles de salud— y sostenemos la calidad mediante controles automatizados, medición objetiva y mejora continua.

La política se difunde al equipo y está disponible para las partes interesadas en este repositorio y bajo solicitud al titular.

## Objetivos de calidad (SMART)

| ID | Objetivo | Indicador (KPI) | Meta | Fuente de medición | Frecuencia | Responsable |
|---|---|---|---|---|---|---|
| O1 | Confiabilidad del servicio | Disponibilidad mensual del entorno de producción | ≥ 99,5 % | Dashboard de Vercel / Supabase y logs de error | Mensual | Dirección + Desarrollo |
| O2 | Calidad del código y seguridad | Fallos en `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `node scripts/audit-security.mjs` y `node scripts/audit-compliance.mjs` | 0 fallos en cada release | Pipeline / comandos de verificación | Cada cambio | Desarrollo |
| O3 | Cumplimiento legal | Documentos legales publicados y vigentes, contacto real configurado, consentimientos registrados por versión | 100 % de usuarios activos con consentimiento vigente; 0 hallazgos críticos en auditoría de cumplimiento | `legal_consents`, `scripts/audit-compliance.mjs` | Mensual | Dirección |
| O4 | Protección de datos sensibles | Incidentes S1 por exposición de datos personales | 0 incidentes S1 | `audit_logs`, plan de respuesta a brechas | Continuo / mensual | Dirección + Desarrollo |
| O5 | Respuesta a derechos del titular | Solicitudes ARCO / portabilidad resueltas dentro de plazo legal | 100 % dentro de 10 días hábiles (AAIP) / 1 mes (GDPR) | `data_subject_requests` y `/auditoria` | Mensual | Dirección |
| O6 | Exactitud de cobros y membresías | Activaciones incorrectas o duplicadas de membresía | 0 incidencias | `apply_confirmed_payment` (idempotente), `webhook_events`, `payments` | Mensual | Dirección |
| O7 | Cierre de no conformidades | Acciones correctivas cerradas y verificadas en plazo | ≥ 90 % en ≤ 30 días | `07-ACCIONES_CORRECTIVAS.md` | Trimestral | Dirección + Desarrollo |
| O8 | Trazabilidad de cambios | Cambios de producción documentados y verificados | 100 % de releases con commit y evidencia de verificación | Historial Git + checklist de lanzamiento | Cada release | Desarrollo |

Los resultados se revisan en `06-REVISION_DIRECCION.md`; cuando un objetivo no se alcanza, se abre una acción correctiva en `07-ACCIONES_CORRECTIVAS.md`.
