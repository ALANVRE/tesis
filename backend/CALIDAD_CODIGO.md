# Calidad del código y pruebas · Fase 7

Commit de referencia `adb0dbfe749a20a0230bb66f3cb7b6199409b6bf`. Los cambios se probaron en un checkout independiente. Las pruebas de integración y de Chromium crearon instancias PostgreSQL 17.12 desechables con cuentas sintéticas.

## Diagnóstico

| Prioridad | Hallazgo | Decisión |
| --- | --- | --- |
| Alta | La integración ya ejercitaba JWT, RBAC, idempotencia y publicación concurrente. Faltaban pruebas unitarias de los servicios que deciden identidad, aprovisionamiento, elegibilidad, acceso a intentos y escritura de borradores. | Añadir caracterización de respuestas, efectos y rechazos con dobles de repositorio. Mantener las pruebas reales de PostgreSQL para locks, rollback, índices y disparadores. |
| Media | El filtro HTTP convertía el campo `message` mediante una aserción. Un valor inesperado podía salir en una respuesta cuya forma documentada es `string[]`. El JSON de resultados históricos estaba declarado como `any`. | Validar el tipo del mensaje y usar la descripción de la excepción ante una forma inválida. Representar el JSON histórico como `unknown` conservando el tipo de columna y su serialización. |
| Media | El tipo de retorno de la configuración de PostgreSQL incluía los demás motores de TypeORM. El chequeo completo de TypeScript fallaba al componer las opciones de la base desechable. | Declarar el retorno como la variante de PostgreSQL sin alterar la configuración efectiva. |
| Media | El contexto de cuestionarios cancelaba la solicitud al desmontar, pero el manejador de éxito podía aplicar una respuesta ya resuelta. | Comprobar la señal de cancelación también al recibir datos, igual que en los estados de error y carga. |
| Baja | ESLint registraba 20 errores de formato, cuatro aserciones redundantes y una importación sin uso. | Corregirlos en los tres archivos afectados y retirar un logger sin referencias. |

La revisión cubrió los módulos, las fronteras HTTP y los DTO, las entidades, los servicios de borradores, puntuación e intentos y el flujo de sesión y carga en React. Un recorrido estático de 67 archivos TypeScript de producción no encontró ciclos en los imports locales de valor del backend. La revisión del frontend incluyó cancelación, filtros, estados de carga y error, teclado y seis anchos en Chromium. El diseño y las rutas de Fase 6 se conservaron.

## Regresiones cubiertas

- Autenticación, aprovisionamiento, rol recuperado de la base, filtrado de datos sensibles, manejo de cuentas inexistentes y rechazo de credenciales inválidas.
- Límites y parámetros inesperados de los DTO, orden y límites de páginas de estudiantes y asignaciones, destinatarios inexistentes, rol incorrecto y deduplicación de asignaciones.
- Inserción de preguntas, orden de consulta, reordenamiento y rechazo de identificadores inexistentes.
- Intentos restringidos por propietario, versión de catálogo obsoleta o incompleta, recibos idempotentes, rechazo de respuestas distintas y cálculo GHQ-28 desde el catálogo del intento. La suite anterior conserva las comprobaciones de ambas fórmulas.
- Conflictos de versión de borradores, opciones y referencias inválidas, rechazo de cambios estructurales y de publicaciones vacías. Las suites de PostgreSQL conservan los casos de publicación concurrente, fallo de escritura, migración e inmutabilidad de historiales.
- Endpoints administrativos de lectura respondieron 401 sin sesión y 403 con rol estudiante. Los identificadores inválidos conservaron HTTP 400. El filtro HTTP mantiene el formato de los mensajes válidos y devuelve un mensaje genérico ante fallos internos.

## Revisión final y atomicidad

La revisión de los 18 archivos confirmó que el filtro HTTP conserva los mensajes de texto y usa el mensaje de la excepción cuando recibe una forma inválida. El tipo más preciso de PostgreSQL y el tipo `unknown` del resultado histórico conservan las opciones y los decoradores de columna. La revisión también confirmó que los cambios de formato en preguntas conservan sus validaciones y que el proveedor de cuestionarios descarta respuestas de solicitudes canceladas.

En PostgreSQL 17.12 desechable, un disparador sintético `AFTER DELETE` hizo fallar el borrado con HTTP 500. Antes de la corrección, el grupo permanecía y el estudiante quedaba desvinculado. Ahora la búsqueda con bloqueo, la desvinculación y el borrado usan el mismo `EntityManager` transaccional. Si el borrado falla, se revierten las escrituras. El borrado exitoso conserva el cuerpo y el estado HTTP 200. El grupo ausente sigue devolviendo 404.

La prueba integral comprueba que las solicitudes sin sesión y con rol de estudiante devuelven 401 y 403 y conservan el inventario de prueba. El fallo inducido mantiene el grupo, el vínculo del usuario, las asignaciones y el historial. Al retirar el disparador de prueba y reintentar, se elimina el grupo y su asignación por cascada, se desvincula al estudiante y se conservan su asignación directa, intento y resultado. Los casos unitarios verifican el uso del mismo administrador transaccional, el grupo ausente y la propagación del fallo.

La escritura de asignaciones y la publicación e idempotencia de evaluaciones ya tienen sus propias transacciones. La eliminación de preguntas heredadas y la compactación del orden siguen siendo dos operaciones separadas. También queda por caracterizar la carrera entre mover a un estudiante a un grupo y borrarlo, porque `users.grupoId` no tiene una clave foránea. Esos flujos quedan fuera de la corrección del borrado fallido.

## Cobertura

| Cobertura de líneas | Antes | Después |
| --- | ---: | ---: |
| Unitaria, código de producción | 32,94 % (421/1278) | 56,91 % (728/1279) |
| Integración, código de producción | 82,15 % (1050/1278) | 82,17 % (1051/1279) |
| Integración, medición histórica sobre `src/**/*.ts` | 68,00 % (1050/1544) | 54,25 % (1051/1937) |

Pasaron 111 pruebas unitarias y 56 de integración. La línea base fue de 46 y 55, respectivamente.

| Cobertura de líneas | Fase 7 antes de la revisión | Revisión final |
| --- | ---: | ---: |
| Unitaria, código de producción | 56,91 % (728/1279) | 57,25 % (734/1282) |
| Integración, código de producción | 82,17 % (1051/1279) | 82,52 % (1058/1282) |
| Integración, patrón histórico `src/**/*.ts` | 54,25 % (1051/1937) | 53,89 % (1058/1963) |

La revisión final pasó 114 pruebas unitarias y 57 de integración. Los cuatro casos agregados usan archivos ya incluidos en la Fase 7. Los cambios permanecen en los mismos 18 archivos.

La suite unitaria mantuvo `collectCoverageFrom` y sus patrones de descubrimiento. La medición histórica de integración usa `src/**/*.ts`, que también incorpora archivos `.spec.ts` ajenos a la suite como líneas sin ejecutar. La comparación de producción usa los mismos reportes de Istanbul de ambos puntos, con el mismo conjunto de 67 rutas de código de producción y las mismas reglas de cálculo. Conserva la instrumentación completa en los reportes originales.

```bash
npm run test:cov -- --runInBand --coverageDirectory=/tmp/tesis-unit
npm run test:e2e -- --rootDir . --runInBand --coverage \
  --collectCoverageFrom='src/**/*.ts' --coverageDirectory=/tmp/tesis-e2e
./node_modules/.bin/tsc --noEmit
./node_modules/.bin/eslint '{src,apps,libs,test}/**/*.ts'
npm run build
```

En el frontend pasaron `npm run lint` y `npm run build`. Chromium pasó con datos sintéticos en seis anchos, con navegación de teclado, roles, edición y publicación, exportaciones, filtros y paginación. Las evidencias y los reportes se mantuvieron fuera de Git.

## Límites y trabajo pendiente

La meta aspiracional de 70 % de cobertura unitaria requiere caracterizar más rutas de error en el acceso a PostgreSQL, el arranque y la persistencia de publicaciones. La integración es la evidencia principal para la reversión, los bloqueos y la inmutabilidad. Las comprobaciones de accesibilidad fueron funcionales, sin una auditoría formal de conformidad.

Las cuatro migraciones, los índices, las semillas, los catálogos y el motor de puntuación conservan su código. El servicio desplegado mantuvo el commit de Fase 6.1 y su inventario persistente coincidió en solo lectura.
