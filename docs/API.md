# API REST

Referencia del commit `6823b658818297958824d2d652ae56ef0e8bd478`. Todas las rutas llevan el prefijo `/api`. Los roles son `admin` y `student`. **Sesión** permite ambos. **Pública** indica que la ruta omite el guard JWT. Una operación protegida devuelve 401 si el token falta o es inválido, y 403 si el rol autorizado no coincide. La API acepta `Authorization: Bearer TOKEN_DE_PRUEBA`. Ese marcador no es un token válido.

Salvo donde se indica, los GET, PATCH, PUT y DELETE responden 200 y los POST responden 201. Un guion en la tabla indica que la operación no declara cuerpo ni consulta adicional. El filtro devuelve errores con `statusCode`, `message` como arreglo de texto, `timestamp` y `path`. Los DTO se transforman y rechazan propiedades ajenas con 400. Los identificadores con `ParseIntPipe` rechazan formato inválido con 400. Algunas rutas antiguas de grupos y preguntas usan coerción numérica directa, así que no ofrecen la misma validación de formato. Un fallo interno devuelve 500 con un mensaje genérico. Las respuestas llevan `Cache-Control: no-store`.

## Sesión, usuarios y estudiantes

| Método y ruta | Rol | Parámetros y validación | Respuesta y casos específicos |
| --- | --- | --- | --- |
| `GET /api` | Sesión | — | 200, texto `Hello World!`. Es una ruta protegida, sin verificación específica de salud de PostgreSQL. |
| `POST /api/auth/login` | Pública | JSON `email` válido de hasta 150 caracteres y `password` de 6 a 72 caracteres. El servicio también aplica el máximo bcrypt de 72 bytes y rechaza las contraseñas de prueba retiradas. | 201, `{token, usuario:{id,nombre,email,rol}}`. 400 por DTO, 401 por credenciales inválidas. |
| `POST /api/auth/sso` | Pública | La ruta no procesa credenciales ni emite sesión. | **503**, SSO institucional deshabilitado. |
| `GET /api/auth/me` | Sesión | — | 200, `{id,nombre,email,rol}`. |
| `GET /api/auth/students/page` | admin | `page` entero 1–1.000.000, predeterminado 1. `limit` 1–100, predeterminado 10. `search` literal hasta 150 caracteres. `group` admite `none` o un identificador decimal positivo de hasta diez dígitos. | 200, `{data,total,page,limit,totalPages}`. Filas `{id,nombre,email,grupoId}`. Orden por nombre e ID, página ajustada al último valor disponible y una página mínima aun sin registros. |
| `PATCH /api/auth/students/:id/grupo` | admin | ID entero, JSON `{grupoId}` entero positivo o `null` para desvincular. | 200, `{id,nombre,email,grupoId}`. 404 si el estudiante o grupo no existe. |

La API actual no declara endpoints de registro público, edición general de perfiles, listado completo de usuarios, revocación de tokens ni creación de estudiantes. El aprovisionamiento inicial de administrador se configura en el arranque.

## Grupos y asignaciones

| Método y ruta | Rol | Parámetros y cuerpo | Respuesta y casos específicos |
| --- | --- | --- | --- |
| `POST /api/grupos` | admin | JSON `{nombre, descripcion?}`, cadenas. `nombre` ocupa hasta 150 caracteres en PostgreSQL. | 201, grupo creado. |
| `GET /api/grupos` | admin | — | 200, grupos ordenados por ID. |
| `POST /api/grupos/assignments` | admin | Entero `testId`, arreglos opcionales de enteros `grupoIds` y `estudianteIds`. Se requiere al menos un destinatario. | 201, `{created,assignments}` con filas nuevas. Duplicados existentes se omiten. 400 para destinatarios inválidos, 404 para cuestionario ausente. |
| `GET /api/grupos/assignments/:testId` | admin | ID entero positivo hasta 2.147.483.647. `kind=estudiante\|grupo` (estudiante predeterminado), `after` entero 0–2.147.483.647 (0), `limit` 1–100 (20), `recipientId` positivo dentro del rango y `search` literal hasta 150 caracteres. | 200, `{data:[{id,nombre,assignmentId}],total,limit,next}`. `id` identifica al destinatario. `next` es el último ID de asignación visible si hay más filas, o `null`. El total abarca todo el filtro y el cursor es exclusivo. |
| `DELETE /api/grupos/assignments/:assignmentId` | admin | ID entero de la asignación. | 200, entidad eliminada según TypeORM. 404 si no existe. |
| `DELETE /api/grupos/assignments/test/:testId` | admin | ID entero de cuestionario. | 200, `{removed}`, incluso cero. |
| `GET /api/grupos/:id` | admin | ID de grupo. | 200, grupo. 404 si no existe. |
| `PATCH /api/grupos/:id` | admin | ID de grupo y campos parciales del DTO de creación. | 200, grupo actualizado. 404 si no existe. |
| `DELETE /api/grupos/:id` | admin | ID de grupo. | 200, datos de la entidad eliminada. Se desvinculan los usuarios y desaparecen las asignaciones grupales por cascada, dentro de la misma transacción. 404 si no existe. |
| `GET /api/grupos/:id/students` | admin | ID de grupo. | 200, `[{id,nombre,email}]`, orden por nombre e ID. 404 si no existe el grupo. |
| `GET /api/grupos/:id/tests` | admin | ID de grupo. | 200, `[{assignmentId,id,nombre,tipo,activo}]`. 404 si no existe el grupo. |

Un grupo consultado contiene `id,nombre,descripcion,fechaCreacion`. Las mutaciones que devuelven entidades después de `remove` pueden omitir el identificador eliminado.

## Cuestionarios e ítems

| Método y ruta | Rol | Parámetros y cuerpo | Respuesta y casos específicos |
| --- | --- | --- | --- |
| `GET /api/tests` | admin | — | 200, arreglo de cuestionarios. |
| `GET /api/tests/available` | student | — | 200, arreglo de cuestionarios activos asignados al estudiante o su grupo. |
| `GET /api/tests/:id/preguntas` | Sesión | ID entero. Para estudiantes se exige acceso a un cuestionario activo. | 200, preguntas ordenadas. Para estudiante expone `X-Catalog-Version` y `X-Publication-Version` (número o `inicial`). 403 si falta acceso, 404 para ID inexistente en la vista administrativa, 409 por catálogo inválido. |
| `GET /api/tests/:id` | Sesión | ID entero. | 200, cuestionario. 403 si el estudiante no tiene acceso o está inactivo, 404 si el administrador busca un ID ausente. |
| `POST /api/tests` | admin | `nombre`, `descripcion`, `tiempo` cadenas, `preguntas` entero ≥1. `activo` booleano opcional y `tipo` cadena opcional. | 201, cuestionario creado. 409 si el tipo es CHASIDE o GHQ28. Omitir el tipo toma CHASIDE para esta comprobación. |
| `PATCH /api/tests/:id` | admin | ID entero y campos parciales de creación. | 200, cuestionario actualizado. 404 si falta el cuestionario, 409 si está protegido o tiene historial. |
| `PATCH /api/tests/:id/toggle` | admin | ID entero. | 200, cuestionario con actividad invertida. 404 si no existe, 409 si está protegido o tiene historial. |
| `DELETE /api/tests/:id` | admin | ID entero. | 200, entidad eliminada. 404 si no existe, 409 si está protegido o tiene historial o intentos protegidos. |
| `POST /api/preguntas` | admin | `testId` entero, `texto`, `area`, `tipo` cadenas, `opciones` arreglo de cadenas, `orden` entero opcional ≥0. | 201, fila insertada. 404 si falta el cuestionario, 409 si está protegido o tiene historial. |
| `GET /api/preguntas` | admin | Consulta `testId`. | 200, arreglo por `orden,id`; vacío si no se indica el filtro. |
| `POST /api/preguntas/bulk` | admin | El cuerpo no se procesa. | **410**, carga masiva antigua retirada. |
| `DELETE /api/preguntas/test/:testId` | admin | ID entero de cuestionario. | 200, `{deleted:número}`. 404 si falta el cuestionario, 409 si está protegido o tiene historial. |
| `GET /api/preguntas/:id` | admin | ID de pregunta. | 200, pregunta. 404 si no existe. |
| `PATCH /api/preguntas/:id` | admin | ID entero y campos parciales del DTO de creación. Si cambia `testId`, se comprueba también el destino. | 200, pregunta guardada. 404 para recurso ausente, 409 si el cuestionario está protegido o tiene historial. |
| `DELETE /api/preguntas/:id` | admin | ID entero. | 200, `{deleted:true}`; compacta el orden. 404 para recurso ausente, 409 si el cuestionario está protegido o tiene historial. |
| `POST /api/preguntas/:id/move-up` | admin | ID entero. | 201, pregunta después del intercambio con la anterior si existe. 404 para recurso ausente, 409 si no es editable. |
| `POST /api/preguntas/:id/move-down` | admin | ID entero. | 201, pregunta después del intercambio con la siguiente si existe. 404 para recurso ausente, 409 si no es editable. |

Los cuestionarios incluyen `id,nombre,descripcion,activo,tiempo,preguntas,tipo,fechaCreacion,instrucciones,versionPublicada`. Una pregunta incluye `id,testId,texto,opciones,area,tipo,orden`. El número de ítems declarado y las longitudes de cadenas también quedan sujetos al esquema; los DTO heredados no repiten todos sus límites.

## Borradores y publicaciones

| Método y ruta | Rol | Parámetros y cuerpo | Respuesta y casos específicos |
| --- | --- | --- | --- |
| `GET /api/tests/:id/edicion` | admin | ID entero de CHASIDE o GHQ28. | 200, vista de edición. 404 para instrumento no disponible. |
| `POST /api/tests/:id/edicion/borrador` | admin | ID entero. | 201, vista de edición con borrador existente o recién creado. 404 para instrumento no disponible. |
| `PUT /api/tests/:id/edicion/borrador` | admin | ID entero, `{revision,contenido}`. UUID v4 de la revisión vigente y contenido completo descrito abajo. | 200, vista actualizada con nueva revisión. 400 por contenido inválido, 404 por instrumento ausente, 409 por revisión obsoleta. |
| `POST /api/tests/:id/edicion/publicar` | admin | ID entero, JSON `{revision}` UUID v4. | 201, vista con publicación y borrador consumido. 404 por instrumento ausente, 409 por revisión obsoleta, ausencia de cambios, cambios no publicables o catálogo incompatible. |
| `GET /api/tests/:id/edicion/versiones/:numero` | admin | ID y número enteros. El número 0 identifica la línea base. | 200, publicación almacenada con contenido, catálogo, responsable, fecha y resumen. 404 si no existe. |

La vista entrega `{test,current,draft,history,issues}`. El historial resume `numero,publicadoEn,responsable,resumen`. En el borrador, `contenido` exige `nombre` de hasta 150, `descripcion` hasta 2500, ambos con texto visible, `instrucciones` hasta 3000, `activo` booleano y un arreglo de hasta 130 preguntas. Cada pregunta exige texto visible de hasta 500, `area` y `tipo` de hasta 50, entre 2 y 4 opciones únicas de hasta 100 caracteres y `id` opcional, nulo o entero positivo. El servidor además valida IDs del mismo cuestionario y sin duplicados, áreas/tipos del instrumento y exactamente 2 o 4 opciones distintas tras normalizar espacios. Guardar un borrador y publicar son operaciones distintas.

## Intentos, resultados y Dashboard

| Método y ruta | Rol | Parámetros y cuerpo | Respuesta y casos específicos |
| --- | --- | --- | --- |
| `POST /api/resultados/intentos` | student | `testId` entero ≥1, `versionCatalogo` con 64 caracteres hexadecimales minúsculos y `versionPublicada` opcional, nula o entero ≥1. | 201, estado del nuevo intento. 400 por DTO, 403 por falta de acceso, 409 por discrepancia de catálogo o publicación. |
| `GET /api/resultados/intentos/:id` | student | UUID v4 propio. | 200, `{id,testId,versionCatalogo,versionPublicada,iniciadoEn,venceEn,estado,resultadoId,finalizadoEn}`. 404 si no existe o es ajeno. |
| `POST /api/resultados` | student | `{attemptId,respuestas}`. UUID v4 propio y objeto completo de IDs de preguntas a opciones exactas. | 201, `{id}`. Reintento idéntico devuelve el mismo ID; reintento distinto recibe 409. 400 por respuestas inválidas, 403 si se revocó el acceso antes de completar, 404 si el intento es ajeno o inexistente y 409 por incompatibilidad de catálogo detectada por el motor. |
| `GET /api/resultados` | admin | `page` 1–1.000.000 (1), `limit` 1–100 (50), `tipo` hasta 30, `search` hasta 150 y fechas estrictas `YYYY-MM-DD` en `fechaInicio` y `fechaFin`. | 200, `{data,total,page,limit,totalPages}`. Orden por fecha e ID descendentes. Búsqueda por nombre con `LIKE`, incluyendo sus comodines. Rango inclusivo con cierre de día UTC. No devuelve respuestas por ítem. |
| `GET /api/gestion/estudiantes/:id/evaluaciones` | admin | ID entero de estudiante. | 200, `[{id,nombre,asignado,completados}]`, para cuestionarios asignados o con completados. 404 si el usuario no es un estudiante existente. |
| `GET /api/gestion/resumen` | admin | — | 200, `{estudiantes,grupos,cuestionarios,asignaciones,completadas,resultados,activos,actividad}`. La actividad agrega conteos por fecha desde seis días antes de hoy UTC. `completadas` cuenta resultados ligados a intentos. |

El listado administrativo expone `id,estudiante,testId,attemptId,testNombre,perfilVocacional,tipo,fechaFinalizacion,versionPublicada`. Las exportaciones se generan en el frontend a partir de esa información. No hay endpoints de exportación ni de edición o eliminación de resultados. `UpdateResultadoDto` existe sin una ruta que lo utilice.

## Ejemplos sintéticos

En una base desechable, el siguiente ejemplo muestra un criterio de grupo, orden y un cursor. Sustituir el marcador JWT por el token obtenido con una cuenta sintética autorizada.

```text
GET /api/grupos/assignments/2?kind=grupo&after=0&limit=1
Authorization: Bearer TOKEN_DE_PRUEBA
```

```json
{"data":[{"id":7,"nombre":"Grupo sintético","assignmentId":21}],"total":2,"limit":1,"next":21}
```

Para iniciar un intento, enviar los valores reales del catálogo entregado al estudiante por la API de prueba. En la primera publicación nula el frontend transforma el encabezado `inicial` en `null`. La respuesta se usa para enviar las opciones exactas con el UUID recibido. Un objeto incompleto como el siguiente, de un intento sintético abierto y propio, obtiene 400.

```json
{"attemptId":"d376829f-6114-4060-af4a-480fb8b3dd44","respuestas":{}}
```

Para crear una sesión de prueba, `POST /api/auth/login` acepta un cuerpo como `{"email":"estudiante@example.test","password":"FICTICIA_SOLO_EJEMPLO"}`. Las pruebas de integración aprovisionan sus propias credenciales efímeras.

### Recetario de solicitudes

Los ID son ilustrativos. En un ensayo desechable, sustituirlos por los registros que devuelvan las altas, listados y catálogos. Los ejemplos de escritura son independientes y no se deben ejecutar en una base persistente.

| Solicitud sintética | Cuerpo o condición |
| --- | --- |
| `GET /api` | JWT válido. |
| `POST /api/auth/login` | `{"email":"admin@example.test","password":"FICTICIA_SOLO_EJEMPLO"}`. |
| `POST /api/auth/sso` | Sin cuerpo; se espera 503. |
| `GET /api/auth/me` | JWT de la cuenta de prueba. |
| `GET /api/auth/students/page?page=1&limit=10&group=none&search=ana` | JWT admin. |
| `PATCH /api/auth/students/12/grupo` | `{"grupoId":7}`; para desvincular `{"grupoId":null}`. |
| `POST /api/grupos` | `{"nombre":"Grupo sintético","descripcion":"Datos de prueba"}`. |
| `GET /api/grupos` | JWT admin. |
| `POST /api/grupos/assignments` | `{"testId":2,"grupoIds":[7],"estudianteIds":[12]}`. |
| `GET /api/grupos/assignments/2?kind=estudiante&after=0&limit=5&recipientId=12` | JWT admin. |
| `DELETE /api/grupos/assignments/21` | ID de asignación de prueba. |
| `DELETE /api/grupos/assignments/test/2` | Solo elimina las asignaciones del cuestionario de prueba. |
| `GET /api/grupos/7` | JWT admin. |
| `PATCH /api/grupos/7` | `{"descripcion":"Grupo actualizado"}`. |
| `DELETE /api/grupos/7` | Grupo de prueba con una asignación grupal. |
| `GET /api/grupos/7/students` | JWT admin. |
| `GET /api/grupos/7/tests` | JWT admin. |
| `GET /api/tests` | JWT admin. |
| `GET /api/tests/available` | JWT de un estudiante con asignación vigente. |
| `GET /api/tests/2/preguntas` | JWT de estudiante asignado para comprobar las dos cabeceras de versión. |
| `GET /api/tests/2` | JWT del administrador o del estudiante asignado. |
| `POST /api/tests` | `{"nombre":"Cuestionario sintético","descripcion":"Ejemplo","tiempo":"10 min","preguntas":1,"tipo":"LEGADO"}`. |
| `PATCH /api/tests/8` | `{"nombre":"Ejemplo actualizado"}` para cuestionario heredado editable. |
| `PATCH /api/tests/8/toggle` | Cuestionario heredado editable. |
| `DELETE /api/tests/8` | Cuestionario heredado sin historial ni intentos. |
| `POST /api/preguntas` | `{"testId":8,"texto":"¿Ítem de prueba?","opciones":["Sí","No"],"area":"C","tipo":"Interes","orden":0}`. |
| `GET /api/preguntas?testId=8` | JWT admin. |
| `POST /api/preguntas/bulk` | `[]`; se espera 410 con JWT admin. |
| `DELETE /api/preguntas/test/8` | Cuestionario heredado editable. |
| `GET /api/preguntas/31` | JWT admin. |
| `PATCH /api/preguntas/31` | `{"texto":"¿Ítem modificado?"}` en un cuestionario editable. |
| `DELETE /api/preguntas/31` | Ítem de cuestionario heredado de prueba. |
| `POST /api/preguntas/31/move-up` | Ítem editable con un vecino anterior para observar el intercambio. |
| `POST /api/preguntas/31/move-down` | Ítem editable con un vecino siguiente. |
| `GET /api/tests/2/edicion` | ID de instrumento protegido de prueba. |
| `POST /api/tests/2/edicion/borrador` | Abre un borrador de GHQ-28 en el ejemplo. |
| `PUT /api/tests/2/edicion/borrador` | Enviar el `revision` de `draft` y el contenido completo de `draft.contenido`. Por ejemplo, cambiar solo su `instrucciones` a «Lee las opciones antes de responder». |
| `POST /api/tests/2/edicion/publicar` | `{"revision":"67f52062-ce00-4dd1-9dd6-f348ff73405b"}`; usar el UUID devuelto tras guardar. |
| `GET /api/tests/2/edicion/versiones/0` | Consultar la línea base después de la primera publicación. |
| `POST /api/resultados/intentos` | `testId:2`, `versionCatalogo` de la cabecera y `versionPublicada:null` si se recibió `inicial`. |
| `GET /api/resultados/intentos/d376829f-6114-4060-af4a-480fb8b3dd44` | Usar el UUID devuelto al iniciar con el mismo estudiante. |
| `POST /api/resultados` | Para el intento anterior, crear `respuestas` a partir de todos los IDs y una de sus opciones exactas. El ejemplo incompleto anterior devuelve 400. |
| `GET /api/resultados?page=1&limit=10&tipo=GHQ28&fechaInicio=2026-01-01` | JWT admin. |
| `GET /api/gestion/estudiantes/12/evaluaciones` | JWT admin y un estudiante de prueba existente. |
| `GET /api/gestion/resumen` | JWT admin. |

[Arquitectura](ARQUITECTURA.md) · [Reglas de negocio](REGLAS_DE_NEGOCIO.md) · [Matriz histórica de seguridad](../backend/SEGURIDAD.md)

## API de cuestionarios y continuidad de Fase 10

Consulta [las rutas, permisos y respuestas de Fase 10](FASE_10_CUESTIONARIOS.md#api-de-fase-10), disponibles con la configuración explícita del candidato.

La pasarela de demostración devuelve HTTP 401 con `X-Demo-Session: expired` cuando falta una invitación vigente. En una solicitud autorizada añade `X-Demo-Session-Seconds`, con los segundos restantes de la sesión. La autorización continúa comprobándose en el servidor. El frontend usa los encabezados para cerrar la vista cuando corresponda. La ruta heredada de entrega devuelve 409 si el intento requiere la revisión confirmada del flujo nuevo.
