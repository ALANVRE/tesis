# Fase 6 · Rendimiento y escalabilidad

La línea base es el commit `45c7c97db9252b3b227ca47110719e3ffba5e63b`. El trabajo de esta fase está en un checkout separado. Las mediciones y las escrituras de prueba utilizan exclusivamente PostgreSQL desechable. El checkout de servicio se conserva en la Fase 5.1.

## Diagnóstico y cambios

- **Estudiantes.** El navegador descargaba todos los perfiles y filtraba y paginaba localmente. La tabla usa ahora `GET /api/auth/students/page`, solo para administradores. Admite `page`, `limit` de 1 a 100, búsqueda literal insensible a mayúsculas y filtro por grupo o `none`. Ordena por nombre e ID y ajusta una página fuera de rango. La búsqueda espera 200 ms y cancela solicitudes obsoletas. La tabla y el selector de Asignaciones usan esta ruta. La ruta anterior que devolvía todo el directorio se retiró.
- **Dashboard.** Los conteos de cuestionarios se combinan. Los conteos de resultados se mantienen separados para que PostgreSQL pueda usar el índice de intentos cuando corresponda. La actividad reciente usa el índice cronológico. Se conserva la serie de actividad y la consulta de identidad vigente. La interfaz solicita el catálogo solo en las rutas que lo necesitan, con una carga nueva al volver desde una ruta que no lo usa.
- **Resultados y reportes.** El listado aplica `LIMIT` y `OFFSET` directamente sobre una unión de cardinalidad máxima uno a uno (resultado a intento). Evita que TypeORM ejecute primero una consulta de IDs distintos. El conteo usa los mismos filtros sin unir los intentos. Se preservan el total, la fecha y el ID como desempate, la versión del intento y el formato de exportación de la página. Los parámetros se validan en NestJS y el máximo por página es 100. La exportación Excel sigue generándose en el navegador. No se cargan respuestas psicológicas para listar resultados.
- **Cuestionarios y asignaciones.** El listado de evaluaciones disponibles usa un `EXISTS` para comprobar asignación directa o grupal, sin cargar las asignaciones en Node ni ejecutar una segunda consulta. La lectura administrativa de asignaciones usa una página por tipo de destinatario y un cursor por ID de asignación. El frontend usa dos listados independientes con filtros y mantiene las altas y retiros directos y por grupo. La consulta del editor conserva sus datos vigentes, borrador e historial, sin caché de publicaciones. Las consultas de preguntas y de intentos conservan la transacción y los bloqueos que protegen identidad, asignación y versión. Se mantiene el contenido de CHASIDE y GHQ-28.
- **Interfaz.** El login permanece disponible en el paquete inicial. Las rutas habilitadas cargan sus módulos a demanda y muestran un estado accesible mientras se resuelven. Se preservan el diseño, la navegación con teclado y la experiencia móvil.

## Índices y migración

`PerformanceIndexes1760000003000` agrega cuatro índices B-tree. Los índices parciales de `test_assignments` cubren `(estudianteId, testId)` y `(grupoId, testId)` en las ramas que tienen destinatario. Los índices de `resultados` cubren `(tipo, fechaFinalizacion DESC, id DESC)` para el listado filtrado y `(fechaFinalizacion DESC, id DESC)` para el listado global y los intervalos de actividad. Cada uno mejoró el plan sintético con `EXPLAIN (ANALYZE, BUFFERS)`. Las claves primarias, los índices individuales de intentos y la clave compuesta de publicaciones ya soportan sus accesos actuales. El candidato de preguntas por cuestionario y orden no mejoró el plan de 126 filas, por lo que quedó fuera.

La Fase 5 se reconoce como esquema válido con una migración pendiente. Una vez aplicada, la comprobación valida el historial y las definiciones exactas de los cuatro índices activos. Las tres migraciones anteriores y los contratos de tablas permanecen intactos. El migrador usa el bloqueo asesor y una transacción. Se debe conservar la ventana de mantenimiento al desplegar porque `CREATE INDEX` regular bloquea escrituras mientras construye el índice. Las pruebas en PostgreSQL desechable incluyen restauración directa del esquema de Fase 5 y de un esquema con las cuatro migraciones ya aplicadas, reversión transaccional al fallar la creación y reejecución sin cambios.

## Metodología

Se usaron Node.js 24.22.3, Chromium 156, PostgreSQL 17.12 y Vite 8 en Linux x86-64. El contenedor tenía una cuota de cuatro CPU y 32 GiB de memoria. Ambos builds se sirvieron localmente y cada variante arrancó en una base nueva de almacenamiento temporal. Las fixtures crecieron de 100 a 1.000 y 5.000 estudiantes y de 10.000 a 50.000 resultados, con dos asignaciones directas por estudiante y asignaciones grupales. El perfil de resultado sintético es mínimo. Los catálogos sintéticos usan las preguntas semilla del repositorio y no incluyen respuestas ni datos de personas.

Por endpoint y volumen, cuatro solicitudes calentaron el proceso antes de medir los niveles de concurrencia. Se midieron 24 solicitudes a un usuario y cuatro por usuario virtual con 10, 25 y 50 en el escenario grande. Se ejecutó una operación por vez, con identidad sintética autenticada y sin tiempos de espera entre solicitudes. Se registraron p50, p95, p99, solicitudes exitosas por segundo, errores, bytes de respuesta, SQL de nivel superior con `pg_stat_statements` y RSS del backend. Las consultas incluyen la verificación de identidad. Los tiempos incluyen lectura y serialización local. Los resultados de arranque web son medianas de siete sesiones Chromium nuevas, a 390 × 844, sin limitación artificial de red o CPU.

Las escrituras del flujo de evaluación se comprobaron en integración y Chromium sintético. No se usaron como prueba de carga sostenida. Tampoco se midió generación masiva de reportes fuera de una página, saturación prolongada ni la distribución de costos con historiales de publicaciones extensos.

## Medición inicial, previa a la revisión final

Escenario de 5.000 estudiantes y 50.000 resultados, con un usuario. Los tiempos están en milisegundos. Un porcentaje negativo significa que aumentó el p95.

| Operación | p50 antes → después | p95 antes → después | p99 antes → después | Reducción p95 | SQL por petición |
|---|---:|---:|---:|---:|---:|
| Estudiantes | 74,3 → 7,5 | 91,7 → 12,1 | 100,5 → 12,5 | 86,8 % | 2 → 3 |
| Dashboard | 18,9 → 18,0 | 30,4 → 20,3 | 33,8 → 29,8 | 33,4 % | 2 → 2 |
| Resultados sin filtro | 28,9 → 28,7 | 34,1 → 31,0 | 42,5 → 32,1 | 9,2 % | 4 → 3 |
| Resultados GHQ-28 | 24,8 → 11,2 | 34,9 → 12,6 | 48,4 → 13,0 | 63,9 % | 4 → 3 |
| Evaluaciones disponibles | 3,6 → 2,1 | 6,6 → 2,6 | 10,9 → 3,0 | 60,6 % | 3 → 2 |
| Asignaciones | 69,8 → 18,4 | 85,9 → 24,9 | 98,4 → 26,2 | 71,0 % | 2 → 2 |
| Preguntas CHASIDE | 6,0 → 6,6 | 10,1 → 10,1 | 11,5 → 10,6 | 0,7 % | 7 → 7 |
| Preguntas GHQ-28 | 4,6 → 4,9 | 6,2 → 6,7 | 7,3 → 7,2 | -8,0 % | 7 → 7 |
| Editor CHASIDE | 5,2 → 5,8 | 9,0 → 9,6 | 11,7 → 11,2 | -6,6 % | 8 → 8 |

El mismo escenario con usuarios virtuales concurrentes. Las celdas muestran p95 antes → después en milisegundos.

| Operación | 10 usuarios | 25 usuarios | 50 usuarios |
|---|---:|---:|---:|
| Estudiantes | 605,4 → 86,5 | 1052,2 → 84,0 | 2203,1 → 159,2 |
| Dashboard | 80,0 → 121,6 | 201,0 → 236,7 | 346,8 → 433,3 |
| Resultados sin filtro | 216,8 → 143,6 | 339,6 → 363,7 | 625,5 → 634,8 |
| Resultados GHQ-28 | 141,5 → 59,6 | 265,8 → 126,9 | 524,0 → 236,1 |
| Evaluaciones disponibles | 23,8 → 15,0 | 43,8 → 27,4 | 77,6 → 58,4 |
| Asignaciones | 834,2 → 218,4 | 1943,1 → 414,8 | 3924,4 → 659,3 |
| Preguntas CHASIDE | 36,5 → 42,7 | 91,0 → 98,2 | 158,4 → 191,8 |
| Preguntas GHQ-28 | 24,9 → 32,2 | 57,1 → 69,5 | 152,2 → 118,4 |
| Editor CHASIDE | 29,1 → 43,4 | 77,2 → 87,2 | 130,9 → 148,5 |

Se completaron 3.708 solicitudes por variante sin errores. A 50 usuarios, Estudiantes pasó de 25,2 a 362,3 solicitudes/s, Resultados GHQ-28 de 105,9 a 234,8 y Asignaciones de 14,4 a 84,7. El máximo RSS observado bajó de 400,6 a 374,3 MiB.

Estudiantes entregó 9.583 → 1.003 bytes a 100 estudiantes, 97.786 → 1.005 a 1.000 y 497.786 → 1.005 a 5.000. El listado de asignaciones mantuvo 536.935 bytes en el escenario grande. Resultados mantuvo su contrato y tuvo p95 próximos en el caso sin filtro a 50 usuarios. El dashboard eliminó una petición del flujo de entrada administrativo (tres → dos después del login), aunque su p95 aumentó en esta ejecución concurrente. CHASIDE, GHQ-28 y el editor conservaron la cantidad de consultas y mostraron diferencias variables por nivel.

Los planes del ensayo grande pasaron de escaneo secuencial a índice para asignación individual (0,960 → 0,069 ms), grupal (0,617 → 0,024 ms) y resultados filtrados (16,476 → 0,050 ms). Son tiempos del SQL de ejemplo, sin red ni serialización.

| Carga del login | Antes | Después |
|---|---:|---:|
| JavaScript inicial, sin compresión | 350.615 bytes | 287.763 bytes |
| JavaScript inicial, gzip | 107.657 bytes | 94.414 bytes |
| JavaScript total del build, gzip | 107.657 bytes | 115.446 bytes |
| JavaScript transferido en Chromium, mediana | 108.053 bytes | 94.653 bytes |
| Evento de carga, mediana | 150,6 ms | 120,5 ms |
| Primera pintura con contenido, mediana | 220 ms | 200 ms |

El JavaScript inicial comprimido bajó 12,3 %. El total subió con la división de módulos, que traslada parte de la descarga a la navegación posterior.

En la medición inicial pasaron 46 pruebas unitarias y 53 de integración. Cobertura de líneas de 33,07 % y 85,10 %, respectivamente. Ambos builds y ESLint del frontend pasaron. El backend mantuvo 25 errores preexistentes frente a 34 en la línea base, sin reglas ni mensajes nuevos. Las evidencias sintéticas, los planes, el CSV completo y los scripts reproducibles están en `/workspace/scratch/tesis-fase6` fuera del repositorio.


## Revisión final de los tres puntos

### Asignaciones

El listado medido entregaba 5.001 destinatarios en una única respuesta de 536.935 bytes. El volumen venía de las filas completas del cuestionario, incluida la proyección de correo por estudiante. La respuesta era plana, sin objetos relacionales anidados. La única pantalla consumidora usa ahora dos listados independientes con páginas cortas. El selector individual también usa el directorio acotado. Los cambios de filtro y las mutaciones reinician la navegación; la escritura sigue comprobando duplicados en el servidor.

El nuevo contrato de `GET /api/grupos/assignments/:testId` devuelve `{ data, total, limit, next }`. Cada llamada elige `kind=grupo` o `kind=estudiante`, con estudiante como valor predeterminado. Admite `recipientId` exacto, `search` literal sobre el nombre, `limit` entre 1 y 100 (20 por omisión) y `after` como ID exclusivo de la última asignación mostrada. El total corresponde al filtro completo; `next` es nulo al terminar. Los datos de una página contienen solo ID de destinatario, nombre e ID de asignación. El conteo y la página comparten una instantánea SQL. Las tablas y columnas interpoladas proceden de dos constantes, y todos los valores externos son parámetros de PostgreSQL. El cambio de forma está coordinado con la interfaz. Cualquier cliente externo que consumiera el contrato anterior debe actualizarse.

### Dashboard y Resultados

La revisión alternó cuatro corridas de diagnóstico en orden base, candidato anterior, candidato anterior, base. Luego alternó el candidato final y la base dos veces. Cada corrida creó PostgreSQL 17.12 desechable con 5.000 estudiantes y 50.000 resultados. Se registró el uso del cgroup, la cola y tiempo de adquisición del pool de `pg`, las conexiones del backend, RSS, tamaño y consultas SQL. Se ensayó también la vista de Dashboard sin JWT, con HTTP 401 esperado. La espera del pool se estimó con las muestras completadas en ventanas de 100 ms dentro de cada operación.

La cifra inicial de 346,8 → 433,3 ms no fue una diferencia fija. En la alternancia diagnóstica, la base registró p95 de 311,4 y 408,6 ms con 50 usuarios, y el candidato anterior 460,2 y 367,9 ms. En esas cuatro corridas el cgroup usó entre aproximadamente 3,9 y 4,0 CPU y el pool llegó a 10 conexiones con 40 solicitudes en cola. El p95 de adquisición pasó por 183,5, 275,3, 237,4 y 271,5 ms en orden de corrida. El coste del escaneo de resultados se amplificaba por la cola y la cuota de CPU. El candidato final mantiene el conteo de completadas separado para aprovechar el índice de intentos cuando corresponda y usa el índice cronológico para limitar la actividad reciente. El dashboard conserva dos consultas por solicitud autenticada, incluida la identidad. Sin sesión se mantiene HTTP 401 sin consultas SQL.

El índice cuyo primer campo es `tipo` favorece filtros como GHQ-28, pero ese prefijo impide usarlo para entregar directamente el orden cronológico global. En la prueba anterior la consulta sin filtro siguió escaneando y ordenando 50.000 filas. El candidato cronológico redujo ese paso SQL de 15,044 ms a 0,050 ms en una corrida de diagnóstico. La revisión conserva ambos índices con sus órdenes distintos y separa el conteo del join de intentos. Los índices parciales de asignaciones cubren búsquedas por destinatario y cuestionario; sus predicados excluyen la rama del otro tipo cuando el destinatario es nulo. Los cuatro índices agregados carecen de restricciones nuevas y no duplican las claves existentes.

Los roles y la identidad se comprueban en servidor. Las pruebas verifican HTTP 401 y 403, límites inválidos, filtros, página vacía, cursor y orden, además de la ausencia de campos sensibles en la respuesta. Estudiantes y Resultados conservan orden total para datos estables mediante ID como desempate. Su paginación por desplazamiento todavía puede cambiar entre solicitudes si otras transacciones insertan, eliminan o reclasifican filas entre páginas.

### Comparación final

Medianas de los percentiles de dos rondas por versión, con 5.000 estudiantes y 50.000 resultados. Cada variante completó 7.280 operaciones sin errores a lo largo de los cuatro niveles. El caso sin sesión contabiliza HTTP 401 como respuesta esperada. Asignaciones agrupa los dos GET simultáneos del candidato, uno por tipo, y coteja sus bytes combinados frente al GET único anterior.

| Operación, 50 usuarios | p50 ms | p95 ms | p99 ms | Operaciones/s | Bytes JSON | SQL por operación | RSS MiB |
|---|---:|---:|---:|---:|---:|---:|---:|
| Dashboard autenticado | 282,6 → 99,9 | 351,5 → 119,3 | 371,6 → 127,8 | 168,3 → 467,0 | 329,0 → 329,0 | 2,0 → 2,0 | 340,6 → 145,7 |
| Dashboard sin sesión | 18,1 → 14,4 | 38,4 → 33,1 | 45,3 → 35,0 | 2611,4 → 2975,5 | 114,0 → 114,0 | 0,0 → 0,0 | 341,2 → 147,8 |
| Estudiantes | 1388,2 → 119,4 | 1589,9 → 150,8 | 1659,6 → 167,6 | 35,2 → 386,7 | 497786,0 → 1005,0 | 2,0 → 3,0 | 340,6 → 140,3 |
| Asignaciones, ambos listados | 3055,4 → 134,1 | 3377,7 → 152,1 | 3671,5 → 159,7 | 16,0 → 353,8 | 537334,0 → 1446,0 | 2,0 → 4,0 | 383,4 → 265,8 |
| Resultados sin filtro | 541,6 → 116,0 | 643,5 → 148,5 | 668,2 → 157,2 | 88,7 → 402,3 | 5963,0 → 5963,0 | 4,0 → 3,0 | 341,6 → 196,9 |
| Resultados filtrados GHQ-28 | 430,4 → 134,7 | 496,9 → 157,8 | 514,7 → 164,0 | 111,6 → 350,7 | 5857,0 → 5857,0 | 4,0 → 3,0 | 342,2 → 215,0 |
| Evaluaciones disponibles | 67,9 → 36,5 | 83,4 → 44,8 | 86,9 → 45,9 | 710,7 → 1359,2 | 712,0 → 712,0 | 3,0 → 2,0 | 342,1 → 217,3 |

| Operación | p95 a 1 | p95 a 10 | p95 a 25 | p95 a 50 |
|---|---:|---:|---:|---:|
| Dashboard autenticado | 17,0 → 8,6 | 74,8 → 38,8 | 179,4 → 71,6 | 351,5 → 119,3 |
| Dashboard sin sesión | 0,8 → 1,2 | 6,0 → 7,8 | 19,1 → 20,5 | 38,4 → 33,1 |
| Estudiantes | 70,1 → 9,9 | 475,4 → 116,8 | 832,9 → 108,8 | 1589,9 → 150,8 |
| Asignaciones, ambos listados | 84,0 → 6,7 | 865,2 → 54,6 | 1660,6 → 90,6 | 3377,7 → 152,1 |
| Resultados sin filtro | 34,0 → 7,8 | 191,4 → 62,2 | 400,1 → 70,9 | 643,5 → 148,5 |
| Resultados filtrados GHQ-28 | 28,1 → 11,4 | 119,6 → 49,3 | 266,4 → 87,8 | 496,9 → 157,8 |
| Evaluaciones disponibles | 5,2 → 2,7 | 20,3 → 13,7 | 42,2 → 24,0 | 83,4 → 44,8 |

La actividad de siete días pasó de escaneo secuencial a bitmap sobre el índice cronológico. El coste del ejemplo SQL bajó de 10,139 a 1,646 ms. El conteo separado de completadas usó un escaneo solo de índice, con dos búferes y 0,019 ms en la corrida final. La espera p95 del pool para el dashboard autenticado a 50 usuarios bajó de 202,7 a 64,0 ms. El máximo de conexiones observado siguió en 10. La CPU llegó de nuevo a cerca de la cuota, pero el tiempo de la corrida y la espera descendieron. Los tiempos de adquisición no son tiempos exclusivos de ejecución SQL.

En Chromium, la mediana de JavaScript comprimido transferido en login pasó de 108.053 a 94.652 bytes y la mediana del evento de carga de 130,6 a 121,9 ms. La primera pintura se mantuvo en 186 ms. Tras iniciar sesión, el dashboard ejecutó dos peticiones de aplicación frente a tres en la base.

El detalle por ronda, incluidas conexiones, cola, CPU y estrangulamiento, está en `/workspace/scratch/tesis-fase6/revision/mediciones/comparacion-revision.csv`. Los resultados de los niveles bajos y la ruta sin sesión tienen más variabilidad; corresponde leer cada par y no extrapolar capacidad de producción.

### Verificación funcional y de recuperación

Pasaron 101 pruebas automatizadas (46 unitarias y 55 de integración), con 32,94 % de cobertura de líneas unitaria y 85,36 % de integración. Las verificaciones nuevas cubren asignaciones por grupo y por estudiante, filtros literales y por ID, límites, anonimato, roles, cursores, fin de paginación y orden cronológico de resultados cuando coinciden las fechas. Se comprobó el arranque rechazado con la cuarta migración pendiente y el arranque correcto después de restaurar un respaldo que ya contenía las cuatro migraciones. El prechequeo cotejó los índices restaurados y el segundo intento de migración no aplicó cambios. Las escrituras de prueba fueron exclusivamente sintéticas.

Ambos builds, ESLint frontend y `git diff --check` pasaron. ESLint backend conserva 25 incidencias preexistentes, sin incorporaciones. Chromium cubrió 360, 390, 768, 1024, 1440 y 1920 píxeles, permisos, edición y publicación, ambos cuestionarios, idempotencia y exportaciones. Una prueba dirigida comprobó en móvil las páginas 20+6 de asignaciones, navegación hacia atrás, filtros, búsqueda paginada del destinatario y alta y retiro individual.

## Límites y siguiente etapa

- La página de estudiantes limita los datos transmitidos, pero el conteo y la búsqueda literal todavía pueden recorrer candidatos. Si se necesitan búsquedas mucho mayores, medir un índice especializado con texto representativo antes de adoptarlo.
- Los conteos exactos siguen haciendo trabajo proporcional a las filas que cumplen los filtros. Conviene medir el costo de escritura de los índices y la carga sostenida de los conteos en condiciones representativas.
- Las pruebas rápidas son comparaciones del entorno de desarrollo. La concurrencia sostenida, perfiles de resultado más grandes, mayor historial, I/O persistente y tráfico remoto requieren una prueba de capacidad separada y una restauración de respaldo actualizada antes de desplegar.
