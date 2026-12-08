# Mantenimiento

El plan se propone para un operador técnico y perfiles institucionales aún por designar. La ejecución sobre el servicio activo requiere el alcance y la ventana correspondientes. Los ambientes de prueba usan datos sintéticos y PostgreSQL desechable.

## Preventivo

| Frecuencia | Actividad | Responsable propuesto | Evidencia mínima | Criterio de aceptación |
| --- | --- | --- | --- | --- |
| Diaria | Disponibilidad HTTP, sockets, base y espacio. Revisar errores 5xx y antigüedad de la copia. | Operación y base de datos | Hora, SHA, HTTP 200/401, estado PG, espacio, último respaldo. | SHA aprobado, sockets privados, sin errores críticos. Respaldo dentro del RPO aprobado. |
| Semanal | Comprobar archivo externo, SHA-256, permisos y accesos técnicos. Analizar fallos de login y tendencias de errores. | Operación y seguridad | Resultado de huella, revisión de eventos y desviaciones, sin contenido sensible. | Huella coincidente, custodia restringida, hallazgos registrados y asignados. |
| Mensual | Revisar cuentas administrativas y accesos a copias, dependencias y avisos oficiales de seguridad. Comparar rendimiento con línea base y ejecutar regresión aislada cuando haya cambios. | Seguridad, desarrollo y custodia de datos | Inventario de accesos, versiones, avisos, resultados de pruebas y métricas agregadas. | Cuentas justificadas, ningún hallazgo crítico sin decisión, desviaciones con responsable y plazo. |
| Trimestral | Restauración aislada, ejercicio de incidente y comprobación del retorno de código. Revisar retención, RPO/RTO, capacidad y permisos. | Base de datos, operación, privacidad y titular del servicio | Informe de restauración, tiempos, decisiones y seguimiento. | Conteos y huellas verificados, objetivos probados o ajustados, ningún acceso injustificado. |

- Verificar que TypeORM mantiene synchronize y migrationsRun deshabilitados. Ejecutar el prechequeo con destino y perfil verificados, en modo solo lectura. Revisar logs con acceso restringido y sin tokens, cuerpos de evaluación, correos ni credenciales.
- Evaluar actualizaciones con changelog, avisos del fabricante y auditoría de lockfiles cuando el registro lo permita. Guardar en la revisión paquete, versión, exposición real, prioridad y versión propuesta. Valorar regresiones de dependencias transitivas. Evitar cambios automáticos en el servicio.
- Usar datos sintéticos para medir latencia, errores, paginación y volumen. Fijar conjunto de datos, carga y versiones para comparar. Las tendencias de producción requieren política propia de telemetría.
- Consultar el [manual técnico](MANUAL_TECNICO.md), [rendimiento](../backend/RENDIMIENTO.md) y [respaldo](RESPALDO_Y_RECUPERACION.md).

## Correctivo

| Síntoma | Diagnóstico y actuación |
| --- | --- |
| Login HTTP 400 o 401 | Revisar formato y longitud de credenciales en 400. En 401 verificar expiración, fecha del sistema y configuración privada. El propietario confirma credenciales por terminal privada. Si se sospecha compromiso, activar el procedimiento de incidentes. |
| HTTP 403 | Confirmar el rol, la asignación y la propiedad del recurso desde la sesión. La corrección requiere el flujo administrativo autorizado. |
| HTTP 409 | Revisar versión, catálogo, publicación o estado del intento. Un reintento idéntico puede recuperar el resultado existente. Una discrepancia del contenido requiere diagnóstico y evita crear registros adicionales para forzar el envío. |
| HTTP 500 | Correlacionar hora, ruta y estado de servicios sin inspeccionar cuerpos sensibles. Revisar espacio, conexión y transacción. Reproducir con datos sintéticos y escalar si persiste. |
| PostgreSQL inaccesible | Verificar listener, montaje, identidad, versión y disponibilidad desde el cliente autorizado. Conservar contenedor y volumen. Si falta un requisito, aplicar recuperación aislada. |
| Migraciones pendientes o esquema incompatible | Mantener el arranque detenido. Confirmar SHA, versión PG, esquema e historial de solo lectura. Ensayar recuperación y migración en una copia aislada antes de solicitar un cambio operativo. |
| Compilación fallida | Verificar versión de Node/npm y lockfiles. Ejecutar npm ci en checkout aislado y analizar el primer error. Conservar la versión operativa. |
| Puerto ocupado | Identificar dirección, PID, propietario, ejecutable, directorio y SHA. No señalizar procesos desconocidos. Solo se detiene un proceso identificado durante una ventana aprobada. |
| Manifiesto inválido o artefacto alterado | Conservar evidencia de hash, inodo y rutas. Rehacer la preparación en un checkout aislado desde el SHA autorizado. Valorar incidente si el cambio carece de procedencia. |
| Pérdida de contenedor, volumen o secretos | Mantener apagado el arranque incompatible. Recuperar copia externa y custodia privada. Verificar una restauración aislada y registrar la decisión antes de sustituir recursos. |

## Evolutivo

1. Abrir rama desde el SHA aprobado. Registrar motivo, impacto en datos y controles, trazabilidad y criterios de aceptación. Usar el PR como revisión técnica con pruebas e incidencias.
2. Ejecutar regresión, pruebas de permisos, migraciones aisladas, ESLint y compilación. Incluir compatibilidad, integridad, respaldo, procedimiento de retorno e impacto de accesibilidad. Actualizar API y manuales cuando cambien los contratos.
3. Para cambios en instrumentos o puntuación, exigir validación profesional e institucional. Mantener catálogo inmutable por intento y conservar resultados históricos. Cualquier cambio de esquema debe ser incremental y ensayarse con copia aislada.
4. Preparar ventana autorizada, respaldo autorizado, SHA y artefactos verificados. Acordar criterios de suspensión y retorno. Verificar servicio e integridad al finalizar y registrar la conformidad.
