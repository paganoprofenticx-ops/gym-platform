# Plan de respuesta ante incidentes y brechas de seguridad · KINETIC

Documento controlado v1.0 · vigencia 2027-01-01 · vinculado a `docs/iso-9001/07-ACCIONES_CORRECTIVAS.md`.

## 1. Objetivo y alcance

Establecer la detección, contención, evaluación, notificación y mejora ante incidentes que puedan comprometer la confidencialidad, integridad o disponibilidad de datos personales o del servicio. Aplica a Supabase (Auth/DB/Storage), Vercel, Web Push, Mercado Pago y al código de la plataforma.

## 2. Clasificación

| Nivel | Criterio | Ejemplos | Activación |
|---|---|---|---|
| S1 · Crítico | Exposición probable de datos personales o sensibles de titulares, acceso no autorizado a tenant, compromiso de credenciales | Fuga de `students`/`body_measurements`, RLS vencida, secreto de servicio expuesto | Inmediata |
| S2 · Mayor | Indisponibilidad prolongada o degradación que afecta a varios gimnasios sin evidencia de fuga | Caída de Auth, fallo masivo de webhook | < 1 h |
| S3 · Menor | Incidente acotado sin impacto en datos ni disponibilidad general | Error de UI, timeout aislado | Siguiente día hábil |

## 3. Procedimiento (ciclo de respuesta)

1. **Detección y registro:** alertas de Supabase/Vercel, `audit_logs`, reportes de usuarios o `scripts/audit-security.mjs` / `scripts/audit-compliance.mjs`. Abrir un registro en el log de no conformidades con fecha, hora y alcance estimado.
2. **Contención:** rotar credenciales comprometidas (`SUPABASE_SERVICE_ROLE_KEY`, `MERCADOPAGO_ACCESS_TOKEN`, VAPID), revocar sesiones activas en Supabase Auth, desactivar webhooks o integraciones afectadas, aplicar fix o rollback. **No borrar logs**: preservar evidencia para investigación y autoridades.
3. **Evaluación de riesgo:** identificar tablas/registros afectados, categorías de datos (marcar si hay datos sensibles de salud), cantidad de titulares y gimnasios, posibles consecuencias (art. 33/34 GDPR; art. 21 y 31 Ley 25.326).
4. **Notificación a autoridades:**
   - **AAIP (Argentina):** notificar sin demora cuando exista riesgo para los derechos de los titulares, con la información disponible (naturaleza, datos afectados, medidas adoptadas, contacto).
   - **GDPR (si aplica):** notificar a la autoridad de control competente dentro de las **72 horas** desde conocer la brecha, salvo que sea improbable que implique riesgo; si el riesgo es alto, comunicar también a los titulares sin demora indebida.
5. **Comunicación a titulares y al gimnasio:** mensaje claro, sin tecnicismos ni ocultamiento, con acciones recomendadas (cambio de contraseña, revisión de accesos) y canal de contacto.
6. **Erradicación y recuperación:** aplicar la corrección, verificar con `npm run typecheck`, `npm test`, `npm run build`, `node scripts/audit-security.mjs` y `node scripts/audit-compliance.mjs`, y reforzar controles (tests regresivos, reglas RLS, límites).
7. **Cierre y lección aprendida:** documentar causa raíz, timeline, impacto y acciones correctivas con responsable y fecha en `docs/iso-9001/07-ACCIONES_CORRECTIVAS.md`; revisar en la próxima revisión de dirección (cláusula 9.3 ISO 9001).

## 4. Contactos y evidencia

- Responsable del tratamiento y correo de privacidad: `/legal/aviso-legal` (`NEXT_PUBLIC_LEGAL_CONTACT_EMAIL`).
- Autoridad argentina: Agencia de Acceso a la Información Pública (AAIP) — `https://www.argentina.gob.ar/aaip`.
- Evidencia a conservar: `audit_logs`, logs de proveedor (Vercel/Supabase), registro del incidente, copia de notificaciones enviadas y acta de cierre. Retención mínima sugerida: 24 meses.
