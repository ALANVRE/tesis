# Acta de cierre técnico del prototipo

| Dato | Registro |
| --- | --- |
| Repositorio | ALANVRE/tesis |
| Referencia documental publicada | `80714195cd369c188652ebfdf749e027e8a544f7`, rama `mejoras-tesis` |
| Código operativo | `dab2d59a3755d7f4e86e15e4223ea153a2a671c5` |
| Rama principal | `24aa42548af0fee8fa528a68a9754e4c065c270e` |
| Revisión de integración | PR #1 abierto como borrador |
| Fecha de comprobación técnica | 7 de diciembre de 2026, hora de Ecuador |
| Estado del acta | Preparada para revisión. Aprobaciones y firmas pendientes. |

## Alcance completado

| Fase | Resultado registrado |
| --- | --- |
| 0.1–4.1 | Línea base de pruebas, autenticación, motor de evaluaciones, persistencia, migraciones y operación respaldada. |
| 5–7.1 | Interfaz y cuestionarios versionados, rendimiento, calidad, cobertura y borrado transaccional de grupos. |
| 8.1–8.3.5 | Documentación técnica, manuales, infraestructura, HOST nativo y activación controlada del candidato. |
| 8.3.6 | Aplazada. Siguen pendientes el ensayo funcional de los envoltorios, el retorno íntegro y la publicación de la configuración Cloud. |
| 8.4–8.5 | Seguridad y privacidad, continuidad, riesgos, auditoría, trazabilidad, aceptación sintética y dictamen. |
| 8.6 | Consolidación, guía de demostración, inventario, plan institucional y acta. El respaldo de esta fase en GitHub requiere autorización. |

El [inventario](INVENTARIO_ENTREGABLES.md) identifica la documentación, código, pruebas, migraciones y evidencia. La [guía](GUIA_DEMOSTRACION.md) delimita el recorrido propuesto.

## Verificaciones técnicas

- Regresión aislada de **184 pruebas exitosas**: 114 unitarias, 57 de integración y 13 de HOST. Las suites con PostgreSQL utilizaron recursos desechables. Compilaciones, TypeScript, ESLint y `git diff --check` satisfactorios.
- El frontend operativo respondió HTTP `200` y la API protegida respondió `401` sin sesión. PostgreSQL, NestJS y el frontend conservaron escucha privada. El checkout operativo siguió limpio en el SHA registrado.
- Se cotejaron en solo lectura el inventario, el inventario ampliado, la estructura y la identidad de PostgreSQL. Permanecen **140 registros de aplicación**, distribuidos en 9 grupos, 3 usuarios, 2 cuestionarios y 126 preguntas, con **4 migraciones aplicadas**, **0 pendientes** y las 14 relaciones comprobadas sin huérfanos. El cotejo se hizo sin volcar filas. El respaldo externo cifrado y su restauración aislada constan como evidencia previa del propietario.

La [aceptación sintética](PRUEBAS_ACEPTACION.md) identifica los recorridos y sus límites. La [auditoría](AUDITORIA_FINAL.md) conserva los avisos críticos de dependencias y la falta de cotejo oficial de la normativa vigente. El [dictamen](DICTAMEN_PREPARACION.md) conserva los 22 riesgos residuales y el bloqueo R16 sobre datos reales.

## Estado y exclusiones

| Ámbito | Estado |
| --- | --- |
| Cierre técnico | Consolidado para el prototipo y la demostración privada sintética. |
| Entrega académica | Documentación preparada. Evaluación, aprobación y firma pendientes. |
| Piloto institucional real | No autorizado. Sujeto a las condiciones jurídicas, psicométricas, de acceso, retención y seguridad del [plan institucional](PLAN_PENDIENTES_INSTITUCIONALES.md). |
| Producción | No autorizada. Requiere además HTTPS, continuidad, accesibilidad y capacidad verificadas. |

Se excluyen el tratamiento de datos reales, nuevos respaldos operativos, cambios al servicio o la base persistente, publicación de configuración Cloud, correcciones funcionales o de dependencias, publicación de estos documentos y modificaciones del PR #1. Cada actividad requiere autorización separada.

## Revisión y aprobación

| Revisión | Nombre y función | Decisión u observaciones | Fecha y firma |
| --- | --- | --- | --- |
| Técnica | ____________________ | ____________________ | ____________________ |
| Académica | ____________________ | ____________________ | ____________________ |
| Institucional | ____________________ | ____________________ | ____________________ |
