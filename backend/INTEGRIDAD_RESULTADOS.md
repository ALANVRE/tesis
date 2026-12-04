# Integridad y trazabilidad de resultados

## Diagnóstico

El esquema de partida guardaba el nombre del estudiante, el ID y el nombre del cuestionario, las respuestas, la puntuación, el instrumento y la fecha. El nombre puede repetirse o cambiar y no identifica al propietario. La comprobación SHA-256 de la Fase 2 verificaba el contenido vigente antes de puntuar, pero no conservaba el catálogo presentado. Una pérdida de conexión después de guardar podía producir otra fila al reintentar. El esquema anterior se administraba con sincronización automática de TypeORM y carecía de migraciones versionadas.

## Inicio y persistencia

1. Un estudiante autenticado obtiene las preguntas y la cabecera `X-Catalog-Version` como en la Fase 2.
2. `POST /api/resultados/intentos` recibe `testId` y `versionCatalogo`. Comprueba el rol, la asignación, el estado activo y que el catálogo coincida con lo presentado. Si cambió antes de iniciar, devuelve 409 y debe volver a cargarse la evaluación.
3. En una transacción se registra la versión histórica y se emite un UUID v4 con el estudiante autenticado, la evaluación, su nombre y la fecha de inicio de PostgreSQL. El campo `venceEn` se mantiene nulo hasta que se apruebe una política.
4. `POST /api/resultados` recibe únicamente `attemptId` y `respuestas`. El servidor puntúa el catálogo del intento con el motor de la Fase 2. Las fórmulas, los catálogos iniciales y el tratamiento de respuestas inválidas e incompletas se conservan.
5. `GET /api/resultados/intentos/:id` devuelve al propietario solo el identificador del intento, cuestionario, versión, fechas, estado e identificador del resultado. Otros estudiantes reciben 404. Los endpoints de intentos requieren el rol estudiante. El listado administrativo existente conserva sus permisos y respuestas para resultados nuevos e históricos.

| Tabla | Identidad y restricciones |
| --- | --- |
| `evaluation_catalogs` | Una instantánea JSONB por huella SHA-256. La huella incluye el cuestionario, instrumento, IDs, orden, texto, área, tipo y opciones en su orden original. PostgreSQL rechaza actualizaciones, eliminaciones y truncados. |
| `evaluation_attempts` | UUID, propietario mediante FK a `users`, cuestionario mediante FK a `tests` y relación compuesta a la versión de ese cuestionario. Conserva el nombre del cuestionario al iniciar. |
| `resultados` | Una referencia única y opcional `attemptId`. La FK compuesta exige que el resultado y el intento correspondan al mismo cuestionario. El propietario de los resultados nuevos se obtiene desde el intento. El nombre anterior sigue visible como etiqueta de presentación. |

El estado se deriva de la relación persistente. Un intento sin fila de resultado está **abierto**. La inserción de un resultado lo deja **completado** y aporta el ID y `fechaFinalizacion`. Una consulta no puede observar un estado completado sin resultado. No hay estados de cancelación o vencimiento en el servidor mientras estén pendientes sus políticas. Las claves foráneas evitan borrar un cuestionario o usuario del que dependa un intento. Un administrador puede desactivar el cuestionario.

## Idempotencia y transacciones

La entrega bloquea la fila del intento con `FOR UPDATE` y comprueba la identidad del propietario. Si hay un resultado, compara las respuestas sin exigir el orden de las claves. Un reintento idéntico devuelve el mismo ID con 201. Si el contenido cambia, devuelve 409 sin tocar el resultado guardado. La confirmación de una entrega ya completada sigue disponible para el propietario aunque se revoque posteriormente la asignación o se desactive el cuestionario.

Para una entrega nueva, durante la transacción se verifica el cuestionario activo y la asignación actual del propietario. Los bloqueos compartidos conservan esos registros durante la escritura. El servidor valida las respuestas y vuelve a calcular la huella de la instantánea. Si hay una discrepancia, bloquea el guardado. Solicitudes concurrentes se serializan y la restricción única protege incluso frente a una segunda inserción directa. Un fallo revierte la escritura y deja el intento abierto para reintentar.

Una edición de preguntas posterior al inicio no altera la instantánea autorizada. Los intentos ya abiertos se puntúan con las opciones presentadas. Los siguientes inicios requieren la versión vigente. Las instantáneas se deduplican por contenido e instrumento y no contienen información personal.

## Privacidad y compatibilidad histórica

Los resultados anteriores quedan con `attemptId = NULL`. No se reconstruyen identidades a partir de nombres, no se recalculan puntuaciones y no se asigna una versión no comprobable. El listado histórico sigue siendo administrativo.

React conserva el identificador del intento y las respuestas en memoria mientras la evaluación está abierta. Si se pierde la confirmación del guardado, reintenta con el mismo identificador. Cerrar o recargar la pestaña o cerrar sesión descarta ese estado local. Una pestaña cerrada o una confirmación de inicio perdida pueden dejar un intento abierto en la base. No existe todavía reanudación ni limpieza automática. Las rutas de intentos no devuelven instantáneas ni respuestas. El filtro de errores oculta detalles de persistencia, la aplicación desactiva el registro SQL y las pruebas solo usan datos sintéticos. En despliegue, el administrador de PostgreSQL debe mantener desactivados el registro de parámetros sensibles y cualquier captura de cuerpos HTTP. Restringe el acceso a la base y los respaldos según su carácter sensible.

## Tiempo y políticas pendientes

PostgreSQL fija `iniciadoEn` al registrar el inicio. El temporizador visual del navegador conserva la conducta previa y su plazo no autoriza ni rechaza entregas en el servidor. No se activa una caducidad nueva con datos del cliente. Requieren aprobación institucional el momento oficial de inicio, la duración por instrumento, la reanudación, el tratamiento de interrupciones, el número de intentos, el vencimiento, las excepciones y la retención de intentos abandonados. Los criterios psicométricos pendientes permanecen en [MOTOR_EVALUACIONES.md](MOTOR_EVALUACIONES.md).

## Migraciones, respaldo y recuperación

- `1760000000000-baseline` representa las seis tablas anteriores. Crea las tablas que falten en una base vacía. En una base con el esquema de la fase anterior conserva las tablas existentes y se registra en el historial de TypeORM.
- `1760000001000-evaluation-attempts` añade las tablas y restricciones de trazabilidad y una referencia nullable en resultados. Carece de operaciones que borren o recalculen filas. El arranque tiene `synchronize: false` y `migrationsRun: false`. Las migraciones solo se ejecutan por orden explícita.

**Requisito de arranque.** Sobre una copia desechable del esquema anterior, el backend inició y el login y la consulta de cuestionarios respondieron correctamente. El listado administrativo de resultados y las rutas de intentos y entrega requieren las tablas nuevas y la columna `attemptId`. El listado y el inicio de intentos devolvieron HTTP 500 antes de migrar. El arranque no cambió el esquema ni las filas de resultados. Tras la migración, el listado respondió 200 y el inicio de intentos, 201. La respuesta del login o del listado de cuestionarios por sí sola no indica que la Fase 3 esté lista.

Mantén la versión anterior para el flujo completo sobre el esquema persistente actual hasta obtener autorización para migrar. Para habilitar la Fase 3, aplica ambas migraciones antes de activar el backend y el frontend nuevos.

Tras obtener autorización para la base indicada, detener las escrituras de la versión anterior durante el cambio de esquema. Conservar un `pg_dump --format=custom` cifrado y con acceso limitado. Restaurarlo primero con `pg_restore` en una **base aislada**, comprobar el esquema de origen y contrastar conteos y resultados con una muestra sintética protegida. Compilar el backend y cargar `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` y `DB_NAME` desde el entorno autorizado. Desde `backend`, ejecutar:

```bash
npm run build
node dist/database/migrate.js
```

Ambas migraciones pendientes se ejecutan en una sola transacción. Comprobar que una segunda ejecución informa que no hay migraciones pendientes y verificar el acceso administrativo y un intento sintético con la nueva versión. Desplegar juntos frontend y backend porque cambia el contrato de entrega. Si la migración falla, la transacción revierte el DDL. Si se necesita revertir después de confirmar, conservar el estado posterior y preparar la recuperación desde un respaldo en una base separada. Revisar las escrituras posteriores antes de decidir un cambio de conexión. Los métodos `down` se detienen para proteger la trazabilidad. No se aplicó ninguna migración a la base persistente de desarrollo durante esta fase.

## Pruebas

Desde `backend`, usar `npm test -- --runInBand`, `npm run test:e2e -- --runInBand` y `npm run test:cov -- --runInBand`. Integración usa PostgreSQL 17 desechable, parte de un esquema anterior con un resultado histórico sintético y prueba que una segunda migración es inocua. Las pruebas cubren propiedad, asignación, desactivación, versiones históricas, concurrencia, unicidad, una falla de escritura inyectada y el reintento posterior. Chromium se ejecutó contra una base desechable vacía migrada. Se simuló perder la respuesta después del guardado y se confirmó un solo resultado. Ejecuta `npm run build` en backend y frontend.
