# Modelo de datos en PostgreSQL

Las migraciones y el contrato de prechequeo definen el esquema físico. El diccionario se cotejó con PostgreSQL 17.12. Las entidades TypeORM pueden representar asociaciones adicionales.

| Tabla | Columnas y tipos ( ? admite NULL ) | Clave y reglas |
| --- | --- | --- |
| `grupos` | `id serial, nombre varchar(150), descripcion text?, fechaCreacion timestamp` | PK `id`; fecha por defecto `now()`. |
| `users` | `id serial, email varchar(150), password varchar(255), nombre varchar(150), rol varchar(20), grupoId int?, fechaCreacion timestamp` | PK `id`; correo único, rol por defecto `student`. Password almacena un hash. |
| `tests` | `id serial, nombre varchar(150), descripcion text, activo bool, tiempo varchar(50), preguntas int, tipo varchar(30), fechaCreacion timestamp, instrucciones text?, versionPublicada int?` | PK `id`; actividad verdadera y tipo CHASIDE por defecto. |
| `preguntas` | `id serial, testId int, texto text, opciones json, area varchar(50), tipo varchar(50), orden int` | PK `id`; orden por defecto 0. |
| `test_assignments` | `id serial, testId int, grupoId int?, estudianteId int?, fechaAsignacion timestamp` | PK `id`; tres FK con cascada. |
| `evaluation_catalogs` | `version varchar(64), testId int, instrumento varchar(30), preguntas jsonb` | PK `version`; única la pareja `(version,testId)). CHECK de SHA-256 hexadecimal minúsculo, instrumento CHASIDE o GHQ28 y arreglo JSON. |
| `evaluation_attempts` | `id uuid, studentId int, testId int, testNombre varchar(150), versionCatalogo varchar(64), iniciadoEn timestamptz, venceEn timestamptz?, versionPublicada int?` | PK `id`; única la pareja `(id,testId)`. CHECK de plazo posterior al inicio cuando existe. Inicio por defecto `clock_timestamp()`. |
| `resultados` | `id serial, estudiante varchar(150), testId int, testNombre varchar(150), respuestas json, perfilVocacional json?, tipo varchar(30)?, fechaFinalizacion timestamp, attemptId uuid?` | PK `id`; `attemptId` único y nullable. |
| `questionnaire_drafts` | `testId int, revision uuid, baseVersion int?, contenido jsonb, actualizadoPor int, actualizadoEn timestamptz` | PK `testId`, un borrador por cuestionario. CHECK de objeto JSON y fecha por defecto `clock_timestamp()`. |
| `questionnaire_publications` | `testId int, numero int, versionCatalogo varchar(64), contenido jsonb, publicadoPor int?, publicadoEn timestamptz?, resumen text` | PK `(testId,numero)`. CHECK de número ≥0, objeto JSON y autor y fecha nulos solo para versión 0. |
| `migrations` | `id serial, timestamp bigint, name varchar` | PK `id`; historial TypeORM. |

`timestamp` es sin zona y `timestamptz` es con zona. Las fechas de creación o finalización del esquema heredado tienen `now()` como valor predeterminado. `serial` equivale a una columna entera con secuencia.

## Relaciones físicas

El diagrama representa las **14 FK**. La cardinalidad opcional refleja las columnas nulas. `migrations` está aislada.

```mermaid
erDiagram
  TESTS ||--o{ TEST_ASSIGNMENTS : cuestionario
  GRUPOS o|--o{ TEST_ASSIGNMENTS : destinatario_grupal
  USERS o|--o{ TEST_ASSIGNMENTS : destinatario_directo
  USERS ||--o{ EVALUATION_ATTEMPTS : propietario
  TESTS ||--o{ EVALUATION_ATTEMPTS : instrumento
  EVALUATION_CATALOGS ||--o{ EVALUATION_ATTEMPTS : instantanea
  EVALUATION_ATTEMPTS o|--o| RESULTADOS : resultado_unico
  USERS ||--o{ QUESTIONNAIRE_DRAFTS : editor
  TESTS ||--o| QUESTIONNAIRE_DRAFTS : borrador
  TESTS ||--o{ QUESTIONNAIRE_PUBLICATIONS : historial
  USERS o|--o{ QUESTIONNAIRE_PUBLICATIONS : autor
  EVALUATION_CATALOGS ||--o{ QUESTIONNAIRE_PUBLICATIONS : version_catalogo
  QUESTIONNAIRE_PUBLICATIONS o|--o| TESTS : vigente
  QUESTIONNAIRE_PUBLICATIONS o|--o{ EVALUATION_ATTEMPTS : publicada_al_iniciar
  MIGRATIONS {
    int id PK
    bigint timestamp
    varchar name
  }
```

| Origen | Destino físico | Eliminación |
| --- | --- | --- |
| `test_assignments.testId`, `grupoId`, `estudianteId` | PK de `tests`, `grupos`, `users`, respectivamente | CASCADE |
| `evaluation_attempts.studentId`, `testId`, `(versionCatalogo,testId)`, `(testId,versionPublicada)` | `users.id`, `tests.id`, `evaluation_catalogs(version,testId)`, `questionnaire_publications(testId,numero)` | RESTRICT |
| `resultados(attemptId,testId)` | `evaluation_attempts(id,testId)` | RESTRICT |
| `questionnaire_drafts.testId`, `actualizadoPor` | `tests.id`, `users.id` | RESTRICT |
| `questionnaire_publications.testId`, `publicadoPor`, `(versionCatalogo,testId)` | `tests.id`, `users.id`, `evaluation_catalogs(version,testId)` | RESTRICT |
| `tests(id,versionPublicada)` | `questionnaire_publications(testId,numero)` | RESTRICT |

La aplicación comprueba `users.grupoId → grupos.id`, `preguntas.testId → tests.id`, la procedencia de `evaluation_catalogs.testId` y la coherencia entre `questionnaire_drafts.baseVersion` y la publicación vigente. Estas referencias carecen de FK directa. La aplicación elige un destinatario por asignación y deduplica altas. PostgreSQL carece de CHECK XOR y clave única por destinatario. El rol se comprueba en la aplicación. `resultados.testId` histórico carece de FK directa hacia `tests`.

## Índices y secuencias

Además de los índices de PK y unicidad:

| Índice B-tree | Columnas y condición |
| --- | --- |
| `ix_evaluation_attempt_student` | `evaluation_attempts(studentId)` |
| `ix_evaluation_attempt_test` | `evaluation_attempts(testId)` |
| `ix_assignments_student_test` | `test_assignments(estudianteId,testId)` donde `estudianteId IS NOT NULL` |
| `ix_assignments_group_test` | `test_assignments(grupoId,testId)` donde `grupoId IS NOT NULL` |
| `ix_results_type_date_id` | `resultados(tipo,fechaFinalizacion DESC,id DESC)` |
| `ix_results_date_id` | `resultados(fechaFinalizacion DESC,id DESC)` |

Las secuencias `<tabla>_id_seq` pertenecen a `grupos`, `users`, `tests`, `preguntas`, `test_assignments`, `resultados` y `migrations`. El backend crea los UUID de intento y revisión. El catálogo se identifica con SHA-256.

## Historial y migraciones

Los disparadores `protect_evaluation_catalog_rows` y `protect_questionnaire_publication_rows` rechazan UPDATE y DELETE. `protect_evaluation_catalog_truncate` y `protect_questionnaire_publication_truncate` rechazan TRUNCATE. Los cuatro invocan `protect_evaluation_catalog()`. El cuestionario vigente y el borrador siguen sus respectivos flujos de escritura.

Los resultados anteriores conservan nombres y puntuaciones. `attemptId=NULL` los deja fuera de la FK compuesta. Los nuevos se relacionan con el intento y la unicidad limita el resultado a uno por intento. La API carece de rutas para editar o eliminar resultados; el motor usa la instantánea y evita recalcular históricos.

1. `Baseline1760000000000` crea el esquema base en una base vacía o registra el legado compatible.
2. `EvaluationAttempts1760000001000` agrega catálogos, intentos y trazabilidad.
3. `QuestionnairePublications1760000002000` incorpora borradores, publicaciones y claves de versión.
4. `PerformanceIndexes1760000003000` incorpora cuatro índices de rendimiento.

El entorno privado de referencia tiene las cuatro migraciones y cero pendientes. El arranque verifica estructura e historial. [Manual técnico](MANUAL_TECNICO.md) · [Bitácora de migraciones](../backend/BASE_DATOS_MIGRACIONES.md)

## Validación y retorno de Fase 10

El [modelo ampliado](FASE_10_CUESTIONARIOS.md#datos-y-migración) describe las nuevas relaciones, el progreso y las autorizaciones. El retorno suspendiendo el flujo nuevo conserva las cinco migraciones y, en participaciones gestionadas, bloquea las escrituras heredadas. Los resultados históricos que carecen de identificador de intento conservan esa condición.
