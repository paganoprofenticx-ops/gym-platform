# Registro de No Conformidades y Acciones Correctivas (CAPA) · KINETIC

| Campo | Valor |
|---|---|
| Código | ISO-KIN-CA-07 |
| Versión | 1.0 |
| Vigencia | 2027-01-01 |

## Procedimiento (cláusulas 10.2 y 10.3 ISO 9001:2015)

1. **Detección:** fallo de verificación, incidente (`docs/legal/PLAN_RESPUESTA_BRECHAS.md`), reclamo o hallazgo de auditoría. Registrar ID `NC-AAAA-NNN` en la tabla.
2. **Contención inmediata:** evitar impacto adicional (rollback, rotar credenciales, bloquear acceso), preservando evidencia.
3. **Análisis de causa raíz:** aplicar «5 por qué» o diagrama de Ishikawa; distinguir causa técnica, de proceso o de capacitación.
4. **Acción correctiva:** acción concreta (código, migración, documentación o capacitación), responsable y fecha objetivo (objetivo O7: ≥ 90 % cerradas en ≤ 30 días).
5. **Verificación de eficacia:** repetir el control que detectó la no conformidad y comprobar ausencia de recurrencia; registrar evidencia y fecha de cierre.
6. **Prevención y difusión:** actualizar `04-REGISTRO_RIESGOS.md`, tests regresivos o documentos del SGC cuando aplique; informar en la próxima revisión de dirección.

## Registro de no conformidades

| ID | Fecha detección | Origen / descripción | Clasificación | Contención | Causa raíz | Acción correctiva | Responsable | Plazo | Verificación / cierre |
|---|---|---|---|---|---|---|---|---|---|
| *(sin registros operativos cargados a la fecha de emisión del SGC)* | | | | | | | | | |

## Plantilla para nuevos ingresos

`NC-2027-001 | fecha | origen y evidencia | S1/S2/S3 o NC menor/mayor | contención | causa raíz | acción + commit/PR | responsable | fecha objetivo | comando/test + fecha de cierre`

> No se registran no conformidades ficticias. Cada entrada real se conserva por 3 años junto con su evidencia de verificación.
