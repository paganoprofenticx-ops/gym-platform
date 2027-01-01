# Registro de Actividades de Tratamiento (ROPA) · KINETIC

Documento controlado v1.0 · vigencia 2027-01-01 · conforme a Ley 25.326 / 27.699 y art. 30 GDPR cuando resulte aplicable.

Responsable del tratamiento: el gimnasio identificado en `NEXT_PUBLIC_LEGAL_ENTITY_NAME` y `NEXT_PUBLIC_LEGAL_ENTITY_DETAILS` (ver `/legal/aviso-legal`). Encargado tecnológico: KINETIC. Contacto de privacidad: `NEXT_PUBLIC_LEGAL_CONTACT_EMAIL` (o `mailto:` de `VAPID_SUBJECT` si se configura).

## Inventario de actividades

| # | Actividad | Titulares | Datos | Finalidad | Base legal | Encargados | Retención |
|---|---|---|---|---|---|---|---|
| A1 | Alta de cuentas por invitación y autenticación | Admin, entrenadores, alumnos | Nombre, email, hash de contraseña (Supabase Auth), rol, `gym_id`, último ingreso | Acceso autorizado y trazabilidad | Contrato / measures precontractuales | Supabase Auth, Vercel | Relación + 12 meses |
| A2 | Ficha de alumno y DNI | Alumnos | Nombre, apellido, DNI, teléfono, dirección, fecha de nacimiento, estado, entrenador asignado | Identificación, pase QR, contacto | Contrato; consentimiento expreso para datos sensibles | Supabase | Relación + 12 meses (datos fiscales según A3) |
| A3 | Membresías, planes y cobros | Alumnos, administradores | Plan, vigencia, importes ARS, método, comprobantes, `external_reference` de Mercado Pago | Gestión comercial y obligaciones fiscales | Contrato + obligación legal | Supabase, Mercado Pago (solo online preexistente) | Hasta 10 años (obligaciones fiscales/contables) |
| A4 | Control de acceso y asistencia | Alumnos | Token QR HMAC de corta duración, fecha/hora de ingreso, registrador | Seguridad del gimnasio y control de asistencia | Contrato + interés legítimo | Supabase | Relación + 12 meses |
| A5 | Rutinas, sesiones y series | Alumnos, entrenadores | Ejercicios, cargas, repeticiones, RPE, notas técnicas, fechas | Planificación y seguimiento de entrenamiento | **Consentimiento expreso** (datos sensibles, art. 21 Ley 25.326 / art. 9 GDPR) | Supabase; IndexedDB local del propio titular | Relación + 12 meses |
| A6 | Mediciones corporales | Alumnos, entrenadores asignados | Peso, medidas, porcentaje graso, fecha | Seguimiento de progreso | **Consentimiento expreso** (datos sensibles) | Supabase | Relación + 12 meses |
| A7 | Turnos y reservas | Alumnos, personal | Horario, fecha, cupo, reserva, cancelación, asistencia | Organización de clases | Contrato + interés legítimo | Supabase | 12 meses |
| A8 | Notificaciones y Web Push | Usuarios que activan avisos | Endpoint push, claves públicas p256dh/auth, User-Agent, preferencias | Avisos de rutinas y vencimientos de membresía | Consentimiento opt-in | Proveedores FCM/APNs/Mozilla/Windows, Supabase | Hasta baja o rechazo 404/410 |
| A9 | Auditoría de seguridad | Todos | Eventos append-only, actor, acción, entidad, IP/User-Agent de solicitudes | Prevención de fraude, trazabilidad e ISO 9001 | Interés legítimo + obligación de seguridad | Supabase, Vercel | 24 meses |
| A10 | Consentimientos legales y solicitudes de derechos | Todos | Slug/versión/fecha de aceptación, tipo de solicitud, detalle y estado | Prueba de consentimiento y gestión ARCO | Obligación legal | Supabase | 24 meses |
| A11 | Ejercicios y media | Administradores, alumnos | Imágenes/videos de demostración subidos por el gimnasio | Biblioteca de ejercicios | Contrato / titularidad del gimnasio | Supabase Storage (`exercise-media`, privado) | Hasta baja del ejercicio o del tenant |

## Medidas técnicas y organizativas comunes

- Aislamiento multi-tenant por `gym_id` en RLS + FK compuestas + `SECURITY DEFINER` con `search_path = ''`.
- roles y permisos verificados en servidor (`src/lib/auth/guards.ts`, `src/lib/auth/permissions.ts`); `SUPABASE_SERVICE_ROLE_KEY` exclusivamente en servidor.
- TLS/HSTS, CSP con nonce por request, `Rate limiting`, `withTimeout`, auditoría append-only, backups/PITR (configuración operativa del proyecto Supabase).
- Minimización: sin analytics, sin publicidad, sin IP en `legal_consents`, sin cacheo de `/api/`, limpieza de caché privada en logout.

## Encargados y acuerdos de procesamiento (DPA)

Antes de entrar en producción se debe verificar y archivar el DPA o aceptación de términos de cada proveedor: Supabase, Vercel, Mercado Pago (si se habilita cobro online) y proveedores de correo SMTP. Ver `docs/legal/CONFIGURACION_LEGAL.md`.

## Revisión

Revisar este registro al menos una vez al año y cada vez que se incorpora un nuevo tratamiento, proveedor o categoría de datos (cláusula 6.1 ISO 9001:2015 y art. 30 GDPR). La lista de dependencias y servicios se genera automáticamente en `/legal/licencias`.
