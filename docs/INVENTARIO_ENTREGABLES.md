# Inventario de entregables

El repositorio es ALANVRE/tesis. La documentación publicada de referencia corresponde a `80714195cd369c188652ebfdf749e027e8a544f7` en `mejoras-tesis`. El código operativo sigue en `dab2d59a3755d7f4e86e15e4223ea153a2a671c5`. Entre ambos SHA hay dos commits exclusivamente documentales. El PR #1 sigue como borrador. Consulta el [PR](https://github.com/ALANVRE/tesis/pull/1).

## Publicado en GitHub

| Grupo | Entregables |
| --- | --- |
| Índice y diseño | [README](../README.md), [Arquitectura](ARQUITECTURA.md), [Base de datos](BASE_DE_DATOS.md), [API](API.md), [Reglas de negocio](REGLAS_DE_NEGOCIO.md), [Limitaciones](LIMITACIONES_Y_PENDIENTES.md). |
| Manuales y evidencia publicada | [Manual técnico](MANUAL_TECNICO.md), [Manual del administrador](MANUAL_ADMINISTRADOR.md), [Manual del estudiante](MANUAL_ESTUDIANTE.md) y [26 figuras sintéticas](imagenes) incorporadas a los manuales, 14 de administrador y 12 de estudiante. |
| Instalación y operación | [Instalación](INSTALACION.md), [Propuesta de Codex Cloud](CONFIGURACION_CODEX_CLOUD.md), [Despliegue](DESPLIEGUE.md), [Checklist](CHECKLIST_PRODUCCION.md). El documento de Cloud está en GitHub. La configuración de la plataforma permanece aplazada. |
| Seguridad y continuidad | [Seguridad y privacidad](SEGURIDAD_Y_PRIVACIDAD.md), [Respaldo y recuperación](RESPALDO_Y_RECUPERACION.md), [Mantenimiento](MANTENIMIENTO.md), [Gestión de incidentes](GESTION_INCIDENTES.md), [Matriz de riesgos](MATRIZ_RIESGOS.md). |
| Auditoría y aceptación | [Auditoría final](AUDITORIA_FINAL.md), [Matriz de trazabilidad](MATRIZ_TRAZABILIDAD.md), [Pruebas de aceptación](PRUEBAS_ACEPTACION.md), [Dictamen de preparación](DICTAMEN_PREPARACION.md). |
| Código, configuración versionada y dependencias | [Backend](../backend/src), [Frontend](../frontend/src), [manifiesto backend](../backend/package.json), [lockfile backend](../backend/package-lock.json), [manifiesto frontend](../frontend/package.json), [lockfile frontend](../frontend/package-lock.json) y [ejemplo de variables](../backend/.env.example). |
| Pruebas versionadas | 17 suites unitarias bajo [backend/src](../backend/src), [integración API](../backend/test/app.e2e-spec.ts), [integración de migraciones](../backend/test/database-migrations.e2e-spec.ts), [configuración de Jest E2E](../backend/test/jest-e2e.json), [ejecutor HOST](../backend/test/host/run.sh) y [casos HOST](../backend/test/host/listen.test.cjs). |
| Bitácoras y guías previas | [Seguridad](../backend/SEGURIDAD.md), [Motor](../backend/MOTOR_EVALUACIONES.md), [Integridad](../backend/INTEGRIDAD_RESULTADOS.md), [Migraciones](../backend/BASE_DATOS_MIGRACIONES.md), [Administración de cuestionarios](../backend/ADMINISTRACION_CUESTIONARIOS.md), [Rendimiento](../backend/RENDIMIENTO.md), [Calidad](../backend/CALIDAD_CODIGO.md), [Interfaz](../frontend/GUIA_INTERFAZ.md), [README backend](../backend/README.md) y [README frontend](../frontend/README.md). |

Migraciones versionadas, en orden:

1. [Baseline1760000000000](../backend/src/database/migrations/1760000000000-baseline.ts).
2. [EvaluationAttempts1760000001000](../backend/src/database/migrations/1760000001000-evaluation-attempts.ts).
3. [QuestionnairePublications1760000002000](../backend/src/database/migrations/1760000002000-questionnaire-publications.ts).
4. [PerformanceIndexes1760000003000](../backend/src/database/migrations/1760000003000-performance-indexes.ts).

## Solo en el entorno privado o en custodia del propietario

| Material | Ubicación o custodia | Evidencia y alcance |
| --- | --- | --- |
| Cierre Fase 8.6 | Checkout aislado `/workspace/tesis-fase86`. | [Resumen ejecutivo](RESUMEN_EJECUTIVO_FINAL.md), [acta](ACTA_CIERRE_TECNICO.md), [guía](GUIA_DEMOSTRACION.md), este inventario y [plan institucional](PLAN_PENDIENTES_INSTITUCIONALES.md), junto con el índice actualizado y una precisión de privacidad. Pendientes de respaldo autorizado. |
| Evidencia de aceptación Fase 8.5 | Directorio de trabajo privado `/workspace/scratch/tesis-fase85`. | 35 archivos de evidencia visual sintética, incluidos 34 PNG y un PDF. Scripts de navegación, logs de suites y salidas de diagnóstico de dependencias. Los logs y las salidas permanecen fuera de Git. |
| Regresión Fase 8.6 | Directorio privado `/workspace/scratch/tesis-fase86`. | Logs de instalación por lockfile, pruebas unitarias, integración, HOST, compilaciones, TypeScript y ESLint. |
| Acta operativa y comparación de perfil Cloud | Paquete de revisión de Fase 8.3.5 en `/workspace/revision-fase835`. | Acta, textos propuestos completos, comparación y diffs frente al borrador accesible. Incluye un ZIP de seis archivos para revisión. El contenido publicado exacto de Cloud sigue sin cotejarse. |
| Respaldo PostgreSQL y copia externa | Volumen privado autorizado y copia cifrada en custodia externa del propietario. | Restauración aislada confirmada previamente. El repositorio conserva los [procedimientos](RESPALDO_Y_RECUPERACION.md). |
| Operación y custodia | Entorno privado operativo. | Artefactos compilados, manifiesto, registro de identidad, estado PostgreSQL y custodia de secretos. Todos quedan fuera del alcance de la entrega académica. |

Los directorios privados pueden cambiar al recrear el entorno. Registrar disponibilidad y autorización de acceso antes de incluir evidencia adicional en una entrega. La documentación y pruebas versionadas permiten repetir la evaluación con registros sintéticos.
