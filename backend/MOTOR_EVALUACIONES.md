# Motor de evaluaciones CHASIDE y GHQ-28

El motor guarda una evaluación finalizada solo cuando el estudiante autenticado tiene acceso al cuestionario activo, el catálogo coincide con el mostrado y las respuestas satisfacen todas las validaciones. Las puntuaciones describen las reglas del software. La revisión del código y los datos de desarrollo no acredita validez científica ni clínica.

## Arquitectura y datos

1. El estudiante obtiene sus evaluaciones asignadas en `GET /api/tests/available`. La asignación y la actividad del cuestionario se verifican en el servidor al abrirlo y al enviar.
2. `GET /api/tests/:id/preguntas` usa las filas de PostgreSQL ordenadas por `orden` e `id`. Para el estudiante, valida el catálogo y entrega la cabecera `X-Catalog-Version`, expuesta por CORS. La versión es SHA-256 de la evaluación, el instrumento y los campos ordenados de cada pregunta, incluidas las opciones en su orden original. Es un identificador de contenido.
3. React muestra ese catálogo y guarda el borrador solo en memoria. Si la API falla, muestra el error y permite volver a la lista. Los JSON del frontend siguen en el repositorio y carecen de importaciones durante este flujo.
4. `POST /api/resultados` acepta `testId`, `versionCatalogo` y `respuestas`, un objeto cuyos índices son IDs de PostgreSQL y cuyos valores son las opciones exactas. El servidor deriva la identidad de la sesión y el tipo y nombre de la evaluación autorizada. Relee el catálogo y comprueba la versión antes de calcular.
5. `evaluation-engine.ts` prepara el catálogo, valida las respuestas y calcula el perfil sin consultar la base ni guardar datos. `ResultadosService` persiste una sola fila tras una validación completa. La forma de las puntuaciones y el esquema de resultados permanecen compatibles con los datos históricos.
6. La API confirma el resultado con `201` y devuelve su ID. La interfaz solo anuncia el guardado después de recibir un ID válido. La consulta histórica de resultados sigue reservada a administradores.

PostgreSQL es la fuente efectiva de ejecución. Los JSON del backend abastecen catálogos iniciales vacíos. El build ahora copia esos JSON mediante importación estática. En los arranques posteriores se conservan los metadatos de los cuestionarios existentes, incluida su condición de activo. Los JSON duplicados del frontend se conservaron para revisión antes de decidir su retiro.

## Auditoría de los catálogos

Se compararon ambos pares de JSON y, mediante una consulta de solo lectura, las filas de PostgreSQL de desarrollo. Coincidieron el texto, la clasificación, las opciones y el orden por instrumento. Los IDs son únicos en cada JSON. CHASIDE usa IDs 1–98 tanto en los JSON como en la base revisada. GHQ-28 usa 1–28 en sus JSON y 99–126 en esa base. Los IDs concretos pueden variar entre instancias. No se hallaron huecos en los IDs de origen ni textos duplicados al normalizar mayúsculas y espacios. Las pruebas y el cálculo emplean los IDs de la evaluación devuelta por la API.

### CHASIDE

El catálogo contiene 98 ítems y las opciones exactas «Sí» y «No». «Sí» suma un punto en la clasificación registrada, interés o aptitud, dentro de su área. «No» suma cero. El total por área es interés más aptitud. El perfil se ordena de mayor a menor total. En un empate conserva el orden previo `C, H, A, S, I, D, E`; la posición dentro del empate no representa una preferencia psicométrica.

| Área | Intereses máximos | Aptitudes máximas | Total máximo |
| --- | ---: | ---: | ---: |
| C · Administrativas y Contables | 5 | 4 | 9 |
| H · Humanísticas y Sociales | 5 | 5 | 10 |
| A · Artísticas | 5 | 5 | 10 |
| S · Medicina y Ciencias de la Salud | 8 | 6 | 14 |
| I · Ingenierías y Computación | 5 | 9 | 14 |
| D · Defensa y Seguridad | 6 | 5 | 11 |
| E · Ciencias Exactas y Agrarias | 8 | 22 | 30 |

El mínimo de cada subtotal y total es 0. Por ejemplo, dos respuestas afirmativas a ítems C de interés y una a un ítem C de aptitud dan C = 2 + 1 = 3. Con todas las respuestas afirmativas, el área E llega a 30. La distribución desigual del catálogo, especialmente E, y su relación con el orden de áreas requieren revisión institucional. La clasificación, las ponderaciones y la regla de empate se conservaron. La vista administrativa tiene una escala gráfica heredada de 28 que tampoco representa el máximo de todas las áreas.

### GHQ-28

Hay 28 ítems con cuatro opciones por ítem. El catálogo agrupa siete ítems por dimensión en este orden: síntomas somáticos, ansiedad e insomnio, disfunción social y depresión grave. Los subtotales se guardan con las claves históricas `psicosomaticos`, `ansiedad`, `disfuncionSocial` y `depresion`. Las opciones de las posiciones 1, 2, 3 y 4 puntúan **0, 0, 1, 1**, respectivamente. Para determinar la posición se usa el orden de opciones almacenado en el catálogo presentado al estudiante.

Cada dimensión tiene rango 0–7 y el total 0–28. Por ejemplo, los subtotales 3, 1, 0 y 1 dan total 5. Elegir la primera o segunda opción para todos los ítems suma 0. Elegir la tercera o cuarta para todos suma 28.

La revisión verificó el orden registrado y su correspondencia entre ambas copias JSON y PostgreSQL. La equivalencia clínica del texto y del orden de las opciones queda pendiente de documentación autorizada. El motor devuelve puntuaciones, sin generar diagnósticos. La vista administrativa y la exportación ya contenían una etiqueta «ALTO» para subtotales mayores que 6. Ese umbral heredado se conservó a la espera de una decisión institucional sobre su presentación y respaldo científico.

## Validación y errores

- Catálogo del servidor. Tipo reconocido, cantidad esperada, pertenencia al cuestionario, IDs y textos únicos, texto no vacío, opciones distintas y no vacías, tipos y áreas admitidos. GHQ-28 exige siete ítems por dimensión. CHASIDE exige las siete áreas representadas, 98 ítems y «Sí» y «No». Estas verificaciones estructurales no reasignan preguntas ni reinterpretan las opciones.
- Entrega completa. Cada ID del catálogo debe aparecer una vez en el objeto y cada valor debe coincidir exactamente con una opción. Las preguntas desconocidas, las respuestas de otro cuestionario, los valores ajenos a las opciones y las omisiones reciben HTTP 400.
- Catálogo obsoleto o inconsistente. HTTP 409. Ante una edición, se requiere cargar nuevamente la evaluación. Un administrador conserva acceso a las preguntas para revisar o reparar el catálogo.
- Autenticación y permisos. HTTP 401 sin sesión válida y HTTP 403 si faltan permisos, asignación o si la evaluación está inactiva. La identidad y las puntuaciones enviadas por el cliente quedan fuera del contrato y se rechazan.
- Persistencia. La validación se completa antes de guardar. Los datos previos no se recalculan. La versión verifica coincidencia de contenido, no representa una sesión firmada ni impide solicitar el catálogo vigente a través de la API.
- Red y sesión. Ante un fallo recuperable, el borrador sigue disponible en la página y se puede reintentar. No se usan `localStorage` ni `sessionStorage` para las respuestas. Al vencer la sesión, se vuelve al login y se descarta el estado de la evaluación.

## Tiempo y concurrencia

La interfaz usa un único plazo al comenzar. Revisar respuestas o abrir el diálogo de confirmación conserva el plazo. Al vencer, una evaluación incompleta queda sin guardar. Si todas las respuestas están presentes, se intenta el envío automático existente y solo se anuncia el guardado tras confirmación del servidor. Un fallo permite volver a intentar el envío completo. Un bloqueo en memoria evita solicitudes simultáneas en la misma vista.

La duración se aplica en el navegador. No existe registro de inicio ni plazo verificable en el backend. La política para intentos vencidos, reanudación y posibles ajustes de tiempo requiere aprobación institucional. Una respuesta de red perdida después del guardado puede causar un resultado duplicado en un reintento. Resolverlo requiere diseñar una identidad de intento e idempotencia. La comparación del catálogo usa las filas cargadas en el envío y calcula sobre esa copia. Una edición posterior puede cambiar lo que recibirán futuros estudiantes. Para trazabilidad histórica, conviene persistir versiones inmutables y vincularlas a los intentos.

## Pruebas y mantenimiento

- En `backend`, ejecuta `npm test -- --runInBand`, `npm run test:e2e -- --runInBand` y `npm run test:cov -- --runInBand`. Las pruebas unitarias del motor usan catálogos sintéticos y resultados esperados independientes. Las de integración usan PostgreSQL desechable, conservan las verificaciones de seguridad y cubren ambos perfiles válidos y el rechazo sin persistencia de entregas incorrectas.
- Compila con `npm run build` en ambos componentes. Para lint se puede invocar `./node_modules/.bin/eslint 'src/**/*.ts' 'test/**/*.ts'` desde el backend y `npm run lint` desde el frontend.
- En Chromium sin interfaz gráfica y con cuentas sintéticas sobre PostgreSQL desechable, se comprobó que una evaluación CHASIDE incompleta venció sin mandar solicitudes de guardado. Un GHQ-28 completo conservó sus respuestas después de un fallo de red simulado y se guardó al reintentar. También se verificó la vuelta al inicio al vencer la sesión.
- Próximas decisiones. Validar oficialmente la clasificación CHASIDE, el texto y orden de GHQ-28, las escalas gráficas y el umbral heredado. Diseñar intentos con versiones persistentes, control de tiempo en servidor e idempotencia, y un flujo de publicación de catálogos que permita editar borradores sin interrumpir evaluaciones. El aviso de deprecación de `pg` sigue fuera del alcance de esta fase.
