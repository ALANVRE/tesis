# Administración de cuestionarios

> **Nota de vigencia.** El esquema del editor ya está activo en el entorno privado. El resumen de estudiante es una lectura administrativa por el ID de la ruta. Consultar la [API vigente](../docs/API.md).

## Permisos y API

Las rutas se montan bajo `/api`. El guard global JWT autentica la sesión y el guard de roles exige `admin` en todas las rutas administrativas de esta fase. La identidad del responsable se toma del usuario autenticado. Las credenciales y tokens quedan fuera de las respuestas administrativas.

| Método | Ruta | Función |
| --- | --- | --- |
| GET | `/tests/:id/edicion` | Leer instrumento, contenido vigente, borrador, validación de publicación e historial resumido. |
| POST | `/tests/:id/edicion/borrador` | Abrir o recuperar el borrador compartido del instrumento. |
| PUT | `/tests/:id/edicion/borrador` | Guardar contenido validado mediante DTO y UUID de revisión vigente. |
| POST | `/tests/:id/edicion/publicar` | Validar y publicar el contenido ya guardado para la revisión solicitada. |
| GET | `/tests/:id/edicion/versiones/:numero` | Consultar el contenido completo de una publicación registrada. |
| GET | `/gestion/resumen` | Obtener conteos administrativos globales. |
| GET | `/gestion/estudiantes/:id/evaluaciones` | Consultar asignaciones e intentos completados vinculados a la identidad autenticada del estudiante. |

La edición directa mediante los endpoints heredados devuelve 409 para CHASIDE, GHQ-28 y cuestionarios con una publicación o un catálogo histórico registrado. La carga masiva heredada, `POST /preguntas/bulk`, está retirada y responde 410 a administradores. Las protecciones de autenticación y rol siguen devolviendo 401 a usuarios anónimos y 403 a estudiantes. La ruta retirada no procesa elementos del lote ni llega a una operación de persistencia. El alta individual de preguntas para destinos sin historial usa una inserción explícita. Las rutas de lectura del estudiante conservan sus reglas de asignación y sus comprobaciones de JWT. La consulta de resultados expone la versión publicada cuando se conoce y omite el mapa de respuestas individuales en el listado administrativo. No se asocia un resultado histórico por nombre.

## Flujo de revisión y publicación

Cada instrumento tiene a lo sumo un borrador. Guardar rota el UUID de revisión. El servidor toma un bloqueo sobre la fila del cuestionario en las mutaciones del borrador y en la publicación. Una revisión anterior produce 409 y requiere recargar los datos. Publicar guarda la versión, cambia la proyección vigente, actualiza su referencia y retira el borrador dentro de la misma transacción.

El backend permite publicar nombre, descripción, instrucciones de presentación, disponibilidad y correcciones de espaciado en enunciados. Enunciados nuevos o reescritos, cambios de orden, altas, retiros, opciones y clasificación se pueden preparar, pero su publicación queda bloqueada. La validación compara contra el instrumento vigente y reutiliza `prepareCatalog`. Cualquier revisión que decida aprobar cambios sustantivos necesita autorización institucional y una política de revisión separada. El flujo actual no concede a ningún administrador la capacidad de omitir ese control.

La primera publicación registra una línea base a partir del instrumento anterior. Tiene número cero y carece de fecha y responsable de publicación. Las versiones posteriores registran fecha, responsable y resumen. PostgreSQL protege su historial contra actualización, eliminación y truncado. Recuperar una versión anterior como una nueva publicación se deja para una operación futura.

## Concurrencia y rutas heredadas

El inicio de un intento y la publicación se coordinan mediante bloqueos de lectura y escritura sobre la misma fila del cuestionario. La publicación cambia la referencia vigente y crea el historial atómicamente. Las escrituras heredadas se reservan para cuestionarios de tipos diferentes a CHASIDE y GHQ-28 y sin historial. Esos tipos tampoco pueden iniciar un intento ni publicar una versión. La creación y edición heredadas rechazan introducir un tipo protegido. Estas restricciones evitan que el inicio y la publicación se crucen con una escritura heredada admitida.

## Relación con intentos y resultados

La publicación reutiliza el catálogo inmutable identificado por la huella de las preguntas. Las versiones administrativas y las huellas técnicas son distintos identificadores. Dos publicaciones de metadatos pueden compartir la huella. Los nuevos intentos registran la versión administrativa vigente además de la huella y conservan el nombre al inicio. El frontend envía ambos identificadores para detectar una publicación concurrente entre la consulta y el inicio.

La puntuación de un intento usa su catálogo histórico aunque cambie el instrumento vigente. El envío y sus reintentos conservan las garantías anteriores. Los permisos de asignación y disponibilidad siguen aplicándose al entregar. Desactivar un instrumento conserva sus intentos y resultados históricos, aunque las reglas vigentes pueden impedir nuevas entregas. Los intentos anteriores a esta fase conservan la referencia de publicación nula y sus catálogos originales. El código de puntuación y los archivos semilla de preguntas se conservan.

## Migración y recuperación

`QuestionnairePublications1760000002000` amplía el esquema validado de la Fase 4.1. Añade `questionnaire_drafts`, `questionnaire_publications`, instrucciones en `tests` y referencias nullable en cuestionarios e intentos. El contrato valida el esquema de Fase 4.1 como compatible con una migración pendiente. Los contratos y migraciones anteriores permanecen disponibles. `synchronize` y `migrationsRun` siguen deshabilitados.

1. Compilar y ejecutar `node dist/database/migrate.js --check` desde `backend` con el destino aislado identificado.
2. Verificar restauración y migración con PostgreSQL desechable. Para modificar un entorno persistente, necesitar autorización explícita, ventana sin escrituras, respaldo cifrado, comprobación de su SHA-256, copia externa y recuperación ensayada.
3. Ejecutar `node dist/database/migrate.js` solo sobre el destino autorizado. Repetir `--check`, validar el historial y repetir el comando para comprobar que no quedan migraciones.
4. Ante fallo, verificar la reversión y el estado anterior; si se requiere recuperar después de confirmar la transacción, usar una instancia separada con el respaldo autorizado. La migración no ejecuta un `down` destructivo.

## Pruebas

Las suites preservan las comprobaciones previas de seguridad, puntuación, migraciones e idempotencia. Las ampliaciones cubren un esquema migrado de Fase 4.1, permisos de los endpoints de edición, DTO, referencias y opciones, creación y cambios concurrentes de borradores, bloqueo psicométrico y publicación concurrente, inmutabilidad y puntuación separada de intentos iniciados antes y después de una publicación. Los resultados históricos se comparan antes y después. Chromium usa exclusivamente cuentas y datos sintéticos en PostgreSQL desechable.

La verificación HTTP sobre PostgreSQL desechable confirmó 410 para la carga retirada, 401 sin autenticación, 403 para estudiantes y 409 para escrituras heredadas sobre instrumentos protegidos o con historial. Se comprobaron el rechazo de lotes completos, la ausencia de cambios en preguntas y versiones publicadas, la inserción individual en destinos permitidos, las publicaciones concurrentes y los reintentos idempotentes.
