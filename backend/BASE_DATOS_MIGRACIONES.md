# PostgreSQL, compatibilidad y migraciones

> **Nota de vigencia.** El diagnóstico de seis tablas, dos migraciones y los índices candidatos corresponden a la fase histórica. El [modelo vigente](../docs/BASE_DE_DATOS.md) documenta once tablas y cuatro migraciones. La eliminación de grupos es transaccional y la migración de rendimiento tiene reversión propia para sus índices.

## Diagnóstico de solo lectura

Se inspeccionó PostgreSQL **17.12** del entorno persistente mediante una conexión de solo lectura. El esquema activo es `public`. Se observaron seis tablas, seis claves primarias enteras con secuencias propias, la restricción única de correo y tres claves foráneas en asignaciones. La base carecía de historial `migrations`, tablas de intentos y catálogos, y columna `resultados.attemptId`. El prechequeo la clasificó como **heredada compatible, con migraciones pendientes**. No se ejecutaron DDL, modificaciones de datos, restauraciones, pruebas de carga ni migraciones en esa base.

No se observaron huérfanos de usuario–grupo ni pregunta–cuestionario, asignaciones inválidas o duplicadas, ni grupos de nombres o correos equivalentes repetidos. La inspección encontró cero resultados en esa base. La conservación de resultados anteriores se verificó con registros sintéticos, incluidos resultados de un cuestionario retirado. Solo se obtuvieron metadatos y conteos. No se extrajeron contraseñas, identidades ni respuestas.

| Tabla | Esquema y relaciones |
| --- | --- |
| `users` | ID entero, correo único, contraseña derivada, nombre, rol y grupo opcional. `grupoId` no tiene FK en el esquema heredado. |
| `grupos` | ID entero, nombre, descripción opcional y fecha de creación. |
| `tests` | ID entero, instrumento, estado activo, duración de presentación, número de preguntas y fecha. |
| `preguntas` | ID entero, referencia lógica `testId`, texto, opciones JSON, clasificación y orden. El esquema heredado carece de FK a `tests`. |
| `test_assignments` | ID entero, cuestionario, estudiante o grupo, y fecha. Las tres FK existentes son `ON DELETE CASCADE`. El servicio exige al menos un destinatario por solicitud y verifica duplicados antes de insertar. El esquema carece de unicidad de las combinaciones y de una restricción que exija exactamente un destinatario. |
| `resultados` | ID entero, nombre de presentación, ID y nombre de cuestionario, respuestas y perfil JSON, tipo y fecha. La migración añade `attemptId` nullable y único, con FK compuesta al intento y cuestionario. |
| `evaluation_catalogs` | Tabla de la Fase 3. Huella SHA-256, cuestionario, instrumento e instantánea JSONB. Los disparadores protegen contra cambios, borrados y truncados. |
| `evaluation_attempts` | Tabla de la Fase 3. UUID, propietario, cuestionario, catálogo y fechas. El estado completado se deriva del resultado asociado. Sus FK a usuario, cuestionario y catálogo son restrictivas. |

Las columnas, tipos, nulabilidad y valores por defecto del esquema heredado observado coincidieron con el contrato PostgreSQL 17 derivado de la línea base. Los nombres automáticos de las restricciones de TypeORM difieren de los nombres que PostgreSQL asigna al crear las tablas desde cero. Se comparan sus definiciones, no sus nombres. La auditoría detecta secuencias ausentes, incompatibles o empleadas por una columna distinta. Un desfase entre el valor de una secuencia y el máximo de su ID tras importaciones manuales requiere verificación operativa en una restauración.

Las cascadas heredadas se limitan a asignaciones y pueden revocar acceso al borrar un grupo, usuario o cuestionario. No se propagaron a resultados. Los resultados históricos se conservan con `attemptId = NULL`, aunque el cuestionario original se haya retirado. No se infieren identidades por nombre ni se inventan versiones de catálogo. Las dos relaciones heredadas sin FK se validan antes de migrar, sin corregir automáticamente registros. Incorporar restricciones nuevas a esas relaciones requiere decidir qué debe ocurrir al desvincular un grupo o retirar un cuestionario y revisar el procedimiento de corrección de datos.

### Riesgos de eliminación y restricciones candidatas

- Al eliminar un grupo, el servicio primero desvincula a sus usuarios y luego borra el grupo. Las asignaciones del grupo se eliminan en cascada. Un borrado directo en SQL puede dejar usuarios apuntando al grupo eliminado. Una FK con `ON DELETE SET NULL` es candidata si se confirma que la desvinculación es el comportamiento deseado.
- Eliminar un estudiante elimina en cascada sus asignaciones directas. Con el esquema migrado, PostgreSQL impide eliminar la identidad si tiene intentos. Los resultados heredados conservan su nombre de presentación y carecen de un propietario verificable.
- Eliminar un cuestionario elimina sus asignaciones en cascada y antiguamente podía dejar preguntas huérfanas. Con el esquema migrado se impide eliminar un cuestionario con intentos. Una FK de preguntas con `ON DELETE RESTRICT` requeriría revisar el flujo administrativo de retiro y los cuestionarios sin intentos.
- Un `CHECK` para exigir exactamente un destinatario por asignación y restricciones únicas parciales por cuestionario y destinatario son candidatos para evitar asignaciones ambiguas o duplicadas bajo concurrencia. Incorporarlos requiere comprobar datos existentes y el impacto en las operaciones administrativas. Esta fase no los aplica.

## Índices y consultas

- El índice único de `users.email` sirve al inicio de sesión. La PK de `tests` sirve a consultas de cuestionarios por ID. La PK de UUID de intentos y el índice único de `resultados.attemptId` sirven al bloqueo y a la confirmación de entregas. El esquema nuevo incluye índices de intentos por estudiante y cuestionario.
- En la base heredada no se observaron índices secundarios en asignaciones ni preguntas. En una base desechable con datos sintéticos se compararon planes `EXPLAIN` antes y después de añadir índices candidatos. Para asignaciones, los candidatos son `("estudianteId", "testId") WHERE "estudianteId" IS NOT NULL` y la equivalente por `"grupoId"`. Para preguntas, `("testId", orden, id)` permite filtrar por cuestionario. En el conjunto ensayado, PostgreSQL eligió `Bitmap Index Scan` y mantuvo un paso de ordenamiento.
- Para el listado administrativo con filtro de tipo y fecha, `(tipo, "fechaFinalizacion" DESC)` sustituyó el escaneo secuencial y el ordenamiento por un `Index Scan` en el ensayo. Los índices de asignaciones produjeron un `BitmapOr` de ambos índices. Para el listado general debe medirse por separado `("fechaFinalizacion" DESC)`. Una búsqueda `LIKE '%texto%'` no se resuelve con un B-tree ordinario. El volumen, la cardinalidad, los costes de escritura y el uso de `count` y paginación deben determinar si conviene un índice adicional o un cambio de consulta. No se habilitó `pg_trgm` ni se añadieron los candidatos a una migración en esta fase.

## Comprobaciones y arranque

`schema-contract.pg17.json` contiene la estructura generada por las migraciones verificadas en PostgreSQL 17. El prechequeo lee el catálogo del sistema y contrasta tablas, columnas y nombres exactos, tipos, nulabilidad, valores por defecto, secuencias asociadas, restricciones validadas, disparadores e historial. No usa solo la existencia de una tabla como indicador. Compara definiciones derivadas de PostgreSQL 17. Valida otra versión en una restauración antes de usarla para un despliegue. Las variantes deliberadas de restricciones o disparadores requieren revisión explícita. Los índices secundarios adicionales se pueden evaluar sin modificar el contrato.

- Una base vacía es candidata a ambas migraciones. Una base heredada con el contrato correcto y relaciones coherentes es candidata a la adopción y actualización. Una base parcial, alterada o con un historial inesperado se rechaza con un diagnóstico de metadatos antes de que el comando cree historial.
- `1760000000000-baseline` solo crea las seis tablas si la base es vacía. Si el legado es compatible, registra la línea base sin ejecutar DDL sobre esas tablas. La compatibilidad se comprueba también dentro de la migración.
- `1760000001000-evaluation-attempts` añade las tablas de trazabilidad, sus índices y FK restrictivas y la columna nullable de resultados. Los registros históricos no se reescriben mediante DML.
- Las dos migraciones mantienen el DDL resultante de la Fase 3. Una base desechable creada con las versiones originales pasó la comprobación de compatibilidad, sin reaplicar migraciones ni cambiar el historial o los resultados. El contrato coincidió con el de una instalación nueva. Deshabilitar deliberadamente un disparador produjo un rechazo pese al historial completo.
- TypeORM mantiene `synchronize: false`, `migrationsRun: false` e instalación automática de extensiones desactivada. El backend verifica el esquema e historial antes de iniciar proveedores, ejecutar la carga inicial o abrir el puerto. Si quedan migraciones pendientes o el esquema es incompatible, el proceso termina con un diagnóstico controlado. Compilar y ejecutar las pruebas sigue siendo posible sobre PostgreSQL desechable.
- El comando de migración usa un bloqueo asesor para serializar operadores que utilicen ese comando. Antes de migrar un esquema heredado toma bloqueos que excluyen escrituras, vuelve a comprobar las relaciones y ejecuta el historial y el DDL dentro de la misma transacción. Verifica el contrato final antes de confirmar. Mantén las escrituras externas suspendidas durante la ventana de migración.

Desde `backend`, con variables de conexión ya inyectadas por el mecanismo seguro del entorno:

```bash
npm run build
node dist/database/migrate.js --check
```

`--check` usa una transacción de solo lectura y devuelve un mensaje de compatibilidad y estado pendiente, o un error si la estructura o las relaciones heredadas son incompatibles. No crea el historial de migraciones.

## Respaldo y restauración

### Compatibilidad del prechequeo tras restaurar en PostgreSQL 17.12

En los ciclos de `pg_dump -Fc` y `pg_restore` de los esquemas de las fases 4.1 y 5, la única definición de restricción que cambió en `pg_get_constraintdef` fue el `CHECK` de `public.evaluation_catalogs.instrumento`.

```sql
-- Original
CHECK (((instrumento)::text = ANY ((ARRAY['CHASIDE'::character varying, 'GHQ28'::character varying])::text[])))
-- Restaurado
CHECK (((instrumento)::text = ANY (ARRAY[('CHASIDE'::character varying)::text, ('GHQ28'::character varying)::text])))
```

En la segunda forma, PostgreSQL convierte los elementos a `text` al construir el arreglo. En la primera convierte el arreglo completo a `text[]`. El catálogo de PostgreSQL confirma que el cast de `varchar` a `text` es binario. El operador, el valor de la columna y los dos textos permitidos permanecen iguales. La comparación en PostgreSQL arrojó cero diferencias en 10.009 casos que incluyen los valores admitidos, variantes rechazadas y `NULL`.

El prechequeo reconoce ambas definiciones literales para esa tabla y sigue exigiendo la misma lista de restricciones y el indicador de validación de cada una. Una definición desconocida, un `CHECK` no validado o un cambio de valores permitidos se rechazan. Los demás controles del esquema permanecen estrictos. La suite de integración verifica restauraciones directas de los esquemas heredado, de la Fase 4.1 y de la Fase 5, sin ajustar restricciones manualmente.

### Procedimiento de respaldo

Antes de actualizar una base autorizada, haz un respaldo completo y verifica que pueda restaurarse. Usa herramientas de cliente de la misma versión mayor que el servidor, o una combinación compatible comprobada previamente. La restauración verificada en esta fase usó PostgreSQL 17. Usa una cuenta con permisos de respaldo y restauración adecuados, `PGSERVICE` y un `PGPASSFILE` privado o un mecanismo de gestión de credenciales equivalente. No pases contraseñas por argumentos ni guardes respaldos, archivos de conexión ni secretos en el repositorio.

En una terminal del operador, con directorio privado, destino aislado precreado y cifrado GPG:

```bash
set -o pipefail
umask 077
pg_dump --dbname='service=tesis_origen' --format=custom |
  gpg --symmetric --cipher-algo AES256 --no-symkey-cache --output tesis.dump.gpg

gpg --decrypt tesis.dump.gpg |
  pg_restore --dbname='service=tesis_restauracion_aislada' \
    --single-transaction --exit-on-error --no-owner
```

La restauración se realiza sobre una base vacía independiente. El archivo de `pg_dump` cubre una base. Los roles y otros objetos globales del clúster requieren un respaldo y un plan separados cuando corresponda. Comprueba la lista de tablas, conteos, integridad de las FK y que las secuencias generen el siguiente ID esperado en esa copia. Protege el archivo con permisos restrictivos, conserva la clave por separado en un gestor seguro y evita difusión o almacenamiento de una copia descifrada. Registra hora, versiones, estado del esquema, conteos, comprobaciones y el identificador del respaldo sin datos confidenciales.

## Despliegue y recuperación autorizados

1. Identifica la base y el commit de despliegue. Ejecuta `--check` y resuelve por separado cualquier incompatibilidad. Suspende escrituras antes del respaldo final y de la migración.
2. Genera el respaldo cifrado y prueba su restauración y la migración en una base aislada. Compara el listado administrativo, conteos y registros históricos sintéticos. Verifica login y un intento sintético completo.
3. Tras la autorización específica, con el backend anterior detenido o sin escrituras, ejecuta explícitamente `node dist/database/migrate.js` desde `backend` con las credenciales de migración de la base aprobada.
4. Repite `--check` y el comando de migración. Deben informar un esquema listo y ausencia de migraciones pendientes. Verifica el listado administrativo y un intento sintético antes de habilitar el tráfico. Activa frontend y backend juntos por su contrato de entrega.
5. Si la migración falla dentro de la transacción, verifica la reversión y usa el diagnóstico para decidir el siguiente paso. Después de una migración confirmada, conserva el estado posterior y ensaya la restauración en una **base separada**. Revisa cualquier escritura posterior antes de cambiar la conexión y conserva ambas copias. Los métodos `down` se detienen para evitar una reversión que borre trazabilidad.

La autorización actual solo cubre inspecciones de la base persistente. Este documento no autoriza el paso 3 en ella.

## Pruebas

La suite desechable verifica base vacía, legado válido y alterado, relaciones huérfanas, historial, disparador de inmutabilidad, unicidad, integridad referencial y una falla inyectada en la segunda migración. En esa falla se comprueba la reversión conjunta de las tablas y el historial. También se ensayaron un respaldo cifrado de 40.000 resultados sintéticos, la restauración aislada y la reejecución sin pendientes. Las suites existentes verifican el listado y el flujo de evaluaciones. Chromium confirma un reintento tras perder la respuesta, con un solo resultado persistido.

```bash
npm test -- --runInBand
npm run test:e2e -- --runInBand
npm run test:cov -- --runInBand
```
