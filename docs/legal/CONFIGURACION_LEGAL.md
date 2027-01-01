# Configuración legal obligatoria antes de publicar · KINETIC

Checklist operativa del responsable del tratamiento. Cada punto sin completar es un riesgo legal y un hallazgo del auditor `node scripts/audit-compliance.mjs`.

## 1. Identidad del titular (obligatorio)

Agregar en el entorno de producción (Vercel / servidor):

| Variable | Contenido | Uso |
|---|---|---|
| `NEXT_PUBLIC_LEGAL_ENTITY_NAME` | Razón social o nombre del gimnasio titular | `/legal/aviso-legal`, pie de página |
| `NEXT_PUBLIC_LEGAL_ENTITY_DETAILS` | CUIT, domicilio legal y datos registrales | `/legal/aviso-legal`, `/legal/privacidad` |
| `NEXT_PUBLIC_LEGAL_CONTACT_EMAIL` | Correo real y monitorizado de privacidad y derechos | Derechos ARCO, aviso legal, pie de página |

Si no se define `NEXT_PUBLIC_LEGAL_CONTACT_EMAIL`, se usa el `mailto:` de `VAPID_SUBJECT` **solo en servidor** para mostrarlo en las páginas legales. No se inventan direcciones ficticias: mientras no haya contacto real, la UI lo advierte y el auditor marca no conformidad.

## 2. Aplicar la migración de consentimientos

```powershell
powershell -ExecutionPolicy Bypass -File scripts/apply-migration.ps1 -MigrationFile supabase/migrations/0025_legal_compliance.sql
```

Verificar que `legal_consents` y `data_subject_requests` tengan RLS activa y que los usuarios acepten `LEGAL_VERSION` al ingresar. Un cambio editorial en `src/lib/legal/content.ts` que modifique finalidades o datos sensibles debe incrementar `LEGAL_VERSION` para exigir nueva aceptación.

## 3. Acuerdos con encargados y transferencias

- [ ] Supabase: aceptar DPA y configurar región, retención de logs y backups/PITR.
- [ ] Vercel: aceptar DPA y revisar retención de logs de acceso e IP.
- [ ] Mercado Pago: solo si se habilita cobro online; revisar términos y política de privacidad.
- [ ] SMTP: configurar proveedor con DPA en Supabase Auth para invitaciones y recuperación.
- [ ] Registrar cada DPA y su fecha en `docs/legal/REGISTRO_TRATAMIENTOS.md`.

## 4. Controles operativos

- [ ] `enable_signup = false`; altas solo por invitación de admin.
- [ ] MFA activo en cuentas `super_admin` y `admin`.
- [ ] Rotar cualquier credencial temporaria y no reutilizar claves VAPID de desarrollo en producción.
- [ ] `NEXT_PUBLIC_APP_URL` = origen HTTPS definitivo; Site URL y Redirect URLs de Supabase alineadas.
- [ ] Monitorear `data_subject_requests` desde `/auditoria` y responder dentro de los 10 días hábiles (Ley 25.326) o 1 mes (GDPR).
- [ ] Revisar periódicamente la política de retención de `exercise-media` y ejecutar limpieza de archivos huérfanos.
- [ ] Ante una brecha, seguir `docs/legal/PLAN_RESPUESTA_BRECHAS.md`.

## 5. Verificación automática

```bash
npm run legal:notices   # regenera el inventario de licencias
npm run legal:check     # valida que el inventario esté al día
npm run iso:check       # valida documentación y controles ISO 9001
node scripts/audit-compliance.mjs  # controles legales + ISO + seguridad
```
