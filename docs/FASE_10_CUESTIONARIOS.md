# Fase 10. Cuestionarios personalizados y continuidad de evaluaciones

Implementación en `funcionalidades-cuestionarios` sobre `7f554ebf32e13341642db23093558199bc570e81`. Este documento complementa la [API histórica](API.md), las [reglas de negocio](REGLAS_DE_NEGOCIO.md) y el [modelo de datos base](BASE_DE_DATOS.md). El comportamiento de esta fase requiere `EVALUATION_WORKFLOW=1` en NestJS y `VITE_EVALUATION_WORKFLOW=1` durante la compilación de Vite. Con las funcionalidades desactivadas, las rutas nuevas devuelven 404 a los roles autorizados y el portal conserva el recorrido anterior.

## Constructor y puntuación

El administrador crea un cuestionario personalizado, edita los metadatos y ordena sus preguntas desde un borrador. Puede duplicar preguntas, configurar obligatoriedad, previsualizar el formulario y consultar publicaciones anteriores. Guardar y publicar comprueban la revisión del borrador. Una publicación congela el contenido y su catálogo. Cambiar la disponibilidad es una operación separada. La asignación directa o grupal solo admite personalizados con versión publicada y el estudiante necesita una asignación vigente y un cuestionario activo.

| Tipo | Contenido y validación | Puntuación |
| --- | --- | --- |
| Selección única | Una opción del catálogo fijado | Valor de la opción |
| Selección múltiple | Opciones distintas dentro del límite configurado | Suma de las seleccionadas |
| Escala Likert | Una opción en una escala ordenada con valores crecientes | Valor de la opción |
| Sí/No | Una de las dos opciones fijas | Valor configurado |
| Respuesta abierta | Texto de hasta 500 caracteres | Se excluye del cálculo automático |

Un cuestionario admite hasta 60 preguntas, 10 opciones por pregunta y 12 preguntas abiertas. El documento y el lote de cambios tienen un límite de 80 KiB. Cuando hay puntuación, el servidor calcula el máximo posible, incluidas las preguntas opcionales, y el total obtenido. Una opcional sin responder aporta cero. El máximo de una respuesta múltiple se calcula con los valores más altos hasta el límite de selección. El modo sin puntuación conserva las respuestas y evita interpretar un total. CHASIDE y GHQ-28 conservan sus catálogos, restricciones editoriales y motor de puntuación.

## Persistencia, estados y concurrencia

```mermaid
flowchart LR
    A[Guardar borrador] --> B[Publicar versión y catálogo]
    B --> C[Activar y asignar]
    C --> D[Pendiente]
    D --> E[En progreso]
    E --> F[Guardar cambios y revisión]
    F --> E
    E --> G[Finalizado]
    E --> H[Tiempo agotado]
    G --> I[Autorizar nuevo intento]
    H --> I
    I --> D
```

El intento conserva el cuestionario, la versión, el catálogo y la fecha inicial. El límite opcional de un personalizado es de 1 a 720 minutos y se aplica mediante el reloj de PostgreSQL. Para los instrumentos protegidos se conserva la referencia temporal del intento y la política vigente. Guardar periódicamente envía únicamente cambios y la última pregunta. PostgreSQL confirma la revisión; el navegador conserva en memoria lo que aún está pendiente. El reenvío idéntico de la última operación confirmada devuelve el mismo acuse. Una revisión antigua o un identificador reutilizado con datos diferentes devuelve 409. Tras un conflicto, el estudiante puede recuperar explícitamente la revisión del servidor.

Una participación identifica a un estudiante y cuestionario, incluso si coinciden varias asignaciones. El bloqueo transaccional por participación coordina inicio, guardado, finalización, selección de historial ambiguo y consumo de autorizaciones. La unicidad del resultado por intento se mantiene. Un envío válido genera un comprobante; repetir la misma entrega devuelve el resultado existente cuando sigue vigente el acceso. Una autorización administrativa conserva el motivo, actor, fecha y el nuevo intento que la consumió. Solo se permite una autorización pendiente por par. El intento anterior, su progreso y su resultado siguen disponibles en el historial.

Retirar la asignación o desactivar el cuestionario bloquea acceso, guardado y finalización. La reactivación o restauración de una asignación válida permite retomar el mismo intento si sigue vigente. Tiempo agotado, respuesta inválida o permisos revocados requieren resolver la causa antes de continuar. Un fallo de red puede dejar cambios sin confirmar; **Guardar y salir** espera el acuse.

## Datos y migración

```mermaid
erDiagram
    USERS ||--o{ EVALUATION_PARTICIPATIONS : estudiante
    TESTS ||--o{ EVALUATION_PARTICIPATIONS : cuestionario
    USERS ||--o{ EVALUATION_ATTEMPTS : propietario
    TESTS ||--o{ EVALUATION_ATTEMPTS : cuestionario
    EVALUATION_CATALOGS ||--o{ EVALUATION_ATTEMPTS : catalogo
    QUESTIONNAIRE_PUBLICATIONS o|--o{ EVALUATION_ATTEMPTS : version
    EVALUATION_ATTEMPTS o|--o| EVALUATION_PARTICIPATIONS : intento_vigente
    EVALUATION_ATTEMPTS ||--o| EVALUATION_ATTEMPT_PROGRESS : progreso
    EVALUATION_ATTEMPTS o|--o| EVALUATION_RETRY_AUTHORIZATIONS : consumo
    EVALUATION_ATTEMPTS o|--o| RESULTADOS : entrega
    USERS ||--o{ EVALUATION_RETRY_AUTHORIZATIONS : autor
```

| Objeto | Cambio |
| --- | --- |
| `evaluation_participations` | Clave primaria estudiante/cuestionario, referencia compuesta de propiedad del intento vigente y marca de conflicto histórico |
| `evaluation_attempt_progress` | Una fila por intento, respuestas JSONB, última pregunta, revisión, última operación, huella y fecha de actualización |
| `evaluation_retry_authorizations` | Autor, motivo, fecha y referencia de consumo; índice único parcial para la autorización pendiente |
| `evaluation_attempts` | Índice por estudiante y cuestionario; clave única compuesta para las referencias nuevas |
| `evaluation_catalogs` | El CHECK admite el nuevo instrumento `PERSONALIZADO` |
| `resultados` | Columna JSONB anulable `resumenPersonalizado`; los resultados previos conservan sus datos |

`QuestionnaireWorkflow1760000004000` añade el esquema y completa las participaciones históricas determinables. Si hay más de un intento abierto o coinciden un intento abierto y uno enviado, marca el caso como conflicto para revisión administrativa. Los intentos antiguos conservan sus fechas, asociaciones y respuestas; no se inventa un progreso ausente ni se recalculan resultados. El migrador usa el contrato PostgreSQL 17 y su transacción habitual.

## API de Fase 10

Todas las rutas conservan JWT y rol en NestJS. En el perfil de demostración la pasarela sigue siendo la entrada autorizada. Las rutas administrativas devuelven metadatos de seguimiento, nunca cuerpos de progreso de otros usuarios.

| Método y ruta bajo `/api` | Rol | Datos o respuesta |
| --- | --- | --- |
| POST `/tests/personalizados` | Admin | `{contenido}`; crea el borrador |
| GET `/tests/personalizados/:id` | Admin | Detalle, borrador y versiones |
| POST `/tests/personalizados/:id/borrador` | Admin | Abre el borrador |
| PUT `/tests/personalizados/:id/borrador` | Admin | `{revision, contenido}`; guarda y devuelve la revisión nueva |
| POST `/tests/personalizados/:id/publicar` | Admin | `{revision}`; publica el borrador válido |
| PATCH `/tests/personalizados/:id/disponibilidad` | Admin | `{activo}`; activa o desactiva |
| GET `/tests/personalizados/:id/versiones/:numero` | Admin | Contenido inmutable de la versión |
| GET `/evaluaciones/disponibles` | Estudiante | Tarjetas deduplicadas con estado, progreso y fechas |
| POST `/evaluaciones/intentos` | Estudiante | `{testId}`; empieza o recupera el intento vigente |
| GET `/evaluaciones/intentos/:id/progreso` | Estudiante propietario | Catálogo, respuestas guardadas, posición, revisión y vencimiento |
| PUT `/evaluaciones/intentos/:id/progreso` | Estudiante propietario | `{revision, operacionId, cambios, ultimaPregunta}`; `null` elimina una respuesta. Confirma revisión, fecha y cantidad |
| POST `/evaluaciones/intentos/:id/finalizar` | Estudiante propietario | `{revision}`; confirma identificador y fecha del resultado |
| GET `/evaluaciones/seguimiento` | Admin | Página de 25, con filtros por estudiante, grupo, cuestionario, estado e intervalo |
| GET `/evaluaciones/seguimiento/:estudianteId/:testId/intentos` | Admin | Hasta 100 intentos recientes, con versión, estados inferibles, resultados y autorización |
| POST `/evaluaciones/seguimiento/:estudianteId/:testId/autorizar` | Admin | `{motivo}`, hasta 500 caracteres; concede un nuevo intento |
| POST `/evaluaciones/seguimiento/:estudianteId/:testId/resolver` | Admin | `{intentoId}`; selecciona un intento ante conflicto histórico |

Las entradas inválidas devuelven 400. JWT ausente o inválido devuelve 401, rol o asignación insuficiente 403, intento de otro propietario 404 y revisión antigua, bloqueo histórico o estado incompatible 409. Las rutas anteriores de disponibilidad, inicio y entrega siguen siendo accesibles para clientes antiguos. Con la funcionalidad habilitada, inicio y entrega se coordinan con el mismo servicio. El resumen administrativo añade puntuación personalizada a consulta y exportación.

## Seguridad, privacidad y alcance de la validación

- Los borradores de evaluación permanecen en PostgreSQL. No se agregaron almacenamiento persistente en el navegador, dependencias, servicios ni logs de respuestas.
- Las respuestas abiertas pueden contener datos sensibles. La demostración debe usar solo registros ficticios y conservar vigentes los [bloqueos institucionales](PLAN_PENDIENTES_INSTITUCIONALES.md).
- El seguimiento lista asignaciones vigentes. El historial de un par se conserva cuando se retira su asignación. La revisión 10.4.1 cubre la navegación por historial y las sesiones caducadas en Chromium. La auditoría completa de accesibilidad sigue pendiente.
- Las métricas locales documentan latencias y tamaño de lote bajo concurrencia sintética. El arranque en frío, los límites de las plataformas y sus tiempos extremo a extremo requieren aceptación posterior.

## Activación y retorno

Usar el [procedimiento coordinado para Neon, Render y Vercel](ACTUALIZACION_DEMO_FASE_10.md), con prechequeo y retorno compatible con cinco migraciones.

1. Resolver o aceptar explícitamente los hallazgos de dependencias y obtener autorización de publicación. Validar en un entorno aislado TLS, cuerpo de solicitud, la función privada y la pasarela. Conservar las invitaciones y secretos actuales.
2. Cifrar y verificar un respaldo de Neon y ensayar su restauración aislada. Suspender escrituras, registrar inventario e historial y confirmar el destino con TLS. Usar la conexión directa autorizada.
3. Compilar el backend candidato y ejecutar `node dist/database/migrate.js --check` desde `backend`. Confirmar que la única migración pendiente es la quinta. Aplicar con `node dist/database/migrate.js` y repetir el prechequeo. Una segunda ejecución debe quedar sin cambios.
4. Actualizar Render y Vercel en una ventana coordinada. Validar las compilaciones y pruebas con la funcionalidad desactivada y habilitada. Si se habilita, usar `EVALUATION_WORKFLOW=1` y recompilar Vercel con `VITE_EVALUATION_WORKFLOW=1`. Probar estado, permisos, guardado, reanudación y cierre con datos sintéticos. Reabrir únicamente tras aceptar el candidato.
5. Si la migración falla, confirmar reversión y conservar el perfil anterior. Si falla la aplicación después de migrar, mantener mantenimiento y volver a un artefacto compatible con el esquema de cinco migraciones, con ambas banderas desactivadas si el problema se limita al flujo nuevo. Conservar todos los datos, incluidos los personalizados. El artefacto de cuatro migraciones puede rechazar el esquema ampliado. La migración rechaza su reversión automática. Cualquier restauración requiere decisión separada y reconciliación de las escrituras posteriores al respaldo.

## Línea de auditoría de la Fase 10 y revisión 9.6

La implementación inicial conservó los manifiestos y lockfiles. Esta tabla registra aquella medición histórica. La [auditoría 9.6](AUDITORIA_DEPENDENCIAS_FASE_96.md) contiene las versiones y resultados vigentes del candidato.

| Proyecto | Todas las dependencias | Producción con `--omit=dev` |
| --- | --- | --- |
| Backend | 44, entre ellas 11 altas y 1 crítica | 13, entre ellas 8 altas y 0 críticas |
| Frontend | 24, entre ellas 12 altas y 1 crítica | 8, las 8 altas y 0 críticas |

Los avisos críticos de la instalación completa se reportan en Handlebars y cross-spawn; al omitir desarrollo no aparecen. Las dependencias altas de producción requieren revisar las rutas afectadas por los avisos y probar las actualizaciones compatibles de NestJS, Axios y React Router antes de publicar. Los totales agregados no demuestran por sí solos que una ruta desplegada sea vulnerable. Consultar el [registro de seguridad de la demostración](SEGURIDAD_DEMO_PUBLICACION.md) y mantener abierta su revisión.

## Ensayos reproducibles

Desde `backend`, ejecutar `npm test -- --runInBand`, `npm run test:e2e -- --runInBand`, `npm run test:e2e:host` y `npm run build`. Para el perfil con certificados locales de prueba, ejecutar `bash test/demo/run.sh` después de compilar. Las suites de PostgreSQL requieren Docker local y crean bases desechables. Desde `frontend`, ejecutar `VITE_EVALUATION_WORKFLOW=1 npm run build`, `npm run lint` y `node --test test/gateway.test.js`. Para comprobar el código del backend sin escritura, ejecutar `npx tsc --noEmit` y `npx eslint '{src,apps,libs,test}/**/*.ts'`.

La prueba `frontend/test/workflow.browser.mjs` requiere Playwright disponible en el entorno de ensayos, Chromium y cuentas sintéticas en una base desechable. Con la configuración habilitada en backend y frontend, ejecutar `node --test test/workflow.browser.mjs` desde `frontend`. Usar `WORKFLOW_TEST_ORIGIN` con IPv4 loopback, `WORKFLOW_TEST_ADMIN` y `WORKFLOW_TEST_STUDENT` con las contraseñas sintéticas, `PLAYWRIGHT_MODULE` si el módulo se instala fuera del checkout, `CHROMIUM_BIN` si se utiliza un ejecutable de sistema y `WORKFLOW_TEST_EVIDENCE` para capturas opcionales fuera del repositorio.

### Carga sintética local

PostgreSQL 17.12 builtin C.UTF-8, conexión local en Docker y backend compilado con el flujo habilitado. Se utilizaron preguntas de selección y abiertas. Cada usuario escribió cuatro lotes confirmados. No se incluyeron latencias de red de Vercel, Render o Neon.

| Operación p50/p95 en ms | 5 estudiantes y 10 preguntas | 15 estudiantes y 60 preguntas |
| --- | ---: | ---: |
| Inicio | 60 / 64 | 54 / 95 |
| Guardado | 15 / 23 | 45 / 71 |
| Reanudación | 9 / 21 | 41 / 54 |
| Listado de tarjetas | 6 / 12 | 12 / 21 |
| Finalización | 15 / 16 | 23 / 29 |
| Seguimiento | 4 / 4 | 5 / 9 |
| Guardados confirmados | 20 | 60 |
| Tamaño máximo del lote | 1.147 bytes | 2.472 bytes |
| Conexiones observadas | 6 | 11 |
| RSS del backend al cierre | 113.864 KiB | 147.928 KiB |
| Errores HTTP | 0 | 0 |

La [validación de Fase 10.4.1](VALIDACION_FINAL_FASE_10.md) registra las correcciones de expiración, navegación y compatibilidad, junto con el ensayo de retorno y las nuevas mediciones.
