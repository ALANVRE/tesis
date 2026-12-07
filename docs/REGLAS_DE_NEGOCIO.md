# Reglas de negocio

Referencia funcional de Fase 7. Los estados y puntuaciones aquí descritos corresponden al software implementado. Su validez para uso institucional o clínico requiere evaluación profesional.

## Identidad y asignaciones

- El inicio de sesión usa correo y bcrypt. El JWT identifica la cuenta y el servidor consulta su rol actual. El administrador gestiona grupos, asignaciones, cuestionarios y resultados. El estudiante accede a sus evaluaciones disponibles y a estados y recibos de intentos propios. La API carece de registro público y cambio de roles. SSO devuelve 503.
- Un estudiante puede vincularse a un grupo existente o quedar sin grupo. La administración de grupos verifica permisos. Borrar un grupo bloquea su fila y desvincula usuarios y elimina el grupo en la misma transacción. PostgreSQL elimina por cascada las asignaciones grupales y conserva las asignaciones directas, los intentos y resultados.
- Una solicitud de asignación acepta uno o más destinatarios directos o grupales. El servicio deduplica IDs, exige que los estudiantes tengan el rol correspondiente, comprueba los grupos y serializa altas por cuestionario. Un estudiante tiene acceso si el cuestionario está activo y existe al menos una asignación directa o una de su grupo actual. Varias asignaciones válidas no duplican el cuestionario en su listado.

## Presentación, intento, entrega y publicación

1. Al presentar los ítems, el backend ordena por `orden,id` y valida el instrumento, tamaño, IDs y textos únicos, opciones y clasificación. La huella SHA-256 incluye cuestionario, tipo e ítems ordenados con ID, orden, texto, área, clasificación y opciones. La publicación vigente tiene un identificador separado.
2. El inicio valida identidad, acceso y coincidencia con el catálogo presentado y, si se envía, la publicación. Una transacción registra la instantánea si falta y crea un UUID por inicio. Puede haber varios intentos distintos. El inicio carece de deduplicación por solicitud y la política de número máximo está pendiente.
3. La primera entrega exige que el intento pertenezca al estudiante, mantiene el bloqueo de esa fila, comprueba acceso vigente y puntúa la instantánea. Debe haber exactamente una opción válida por ID del catálogo, sin omisiones ni IDs adicionales. Un intento ajeno o inexistente devuelve 404. Las respuestas inválidas devuelven 400.
4. Un resultado guardado completa el intento. La deduplicación usa el UUID del intento y la comparación exacta de respuestas sin exigir orden de claves. Un reintento idéntico devuelve el ID previo con 201 aun si después se revocó el acceso. Uno distinto obtiene 409. El navegador indica guardado solo tras confirmación.
5. El borrador es compartido, uno por instrumento, y usa un UUID de revisión que cambia al guardar. Se permite publicar metadatos administrativos, disponibilidad y ajustes de espaciado en enunciados. Las altas o retiros de preguntas, cambios de orden, opciones, clasificación y reescrituras requieren validación institucional y se rechazan al publicar. El servidor protege la edición directa de CHASIDE, GHQ-28 y cuestionarios con historial. La carga masiva queda retirada.
6. La publicación toma un bloqueo, crea la línea base 0 si falta, registra versión positiva con autor y fecha, actualiza la proyección vigente y consume el borrador en una transacción. PostgreSQL protege históricos de catálogos y publicaciones frente a modificación, retiro o truncado. Una nueva publicación no cambia las instantáneas de intentos previos.
7. Los resultados históricos anteriores a los intentos mantienen la identidad textual y sus puntuaciones originales. El listado administrativo evita el mapa de respuestas individuales. La exportación a Excel contiene la página visible en XML; el PDF se obtiene al imprimir el detalle. El estudiante puede consultar el estado y recibo de su intento, sin acceso al perfil de puntuación.

El tiempo de referencia se aplica en la interfaz. Al vencer se intenta enviar si la entrega está completa; las evaluaciones incompletas quedan sin guardar. El backend registra inicio y actualmente deja `venceEn` nulo. Las respuestas en curso se guardan en memoria; al recargar, cerrar pestaña o salir de sesión se pierde el borrador local. El estado persistente se deriva de la presencia del resultado, abierto o completado.

## CHASIDE

El catálogo semilla contiene 98 preguntas y siete áreas. Para cada «Sí», se suma un punto en el área y clasificación del ítem (`Interes` o `Aptitud`). «No» aporta cero. El motor devuelve un arreglo con `letra,areaNombre,puntosInteres,puntosAptitud,puntuacionTotal`. Ordena por total descendente; el empate conserva el orden `C,H,A,S,I,D,E`. La vista de detalle muestra las áreas en ese orden fijo y escala su barra al mayor subtotal combinado visible, con mínimo de escala 1.

| Área | Máx. Intereses | Máx. Aptitudes | Máx. total |
| --- | ---: | ---: | ---: |
| C Administrativas y Contables | 5 | 4 | 9 |
| H Humanísticas y Sociales | 5 | 5 | 10 |
| A Artísticas | 5 | 5 | 10 |
| S Medicina y Ciencias de la Salud | 8 | 6 | 14 |
| I Ingenierías y Computación | 5 | 9 | 14 |
| D Defensa y Seguridad | 6 | 5 | 11 |
| E Ciencias Exactas y Agrarias | 8 | 22 | 30 |

Los mínimos son cero. Los máximos dependen de la distribución del catálogo semilla, que es desigual. El motor no aplica normalización ni asigna preferencia a posiciones empatadas.

## GHQ-28

El catálogo tiene 28 ítems, 7 por dimensión y 4 opciones ordenadas por ítem. Las posiciones 1 a 4 puntúan **0–0–1–1**. Los subtotales son `psicosomaticos`, `ansiedad`, `disfuncionSocial` y `depresion`, cada uno de 0 a 7. `total` suma las cuatro dimensiones y va de 0 a 28. Ejemplo sintético: 3, 1, 0 y 1 dan total 5. La vista actual muestra puntuaciones y rangos; el backend no clasifica clínicamente.

La aprobación profesional debe revisar origen y licencia de instrumentos, equivalencia del texto y orden de opciones, clasificación, sesgos, validez en la población objetivo, comunicación de resultados y criterios de intervención. La distribución de CHASIDE, las puntuaciones GHQ-28 y los ejemplos son evidencia del cálculo informático. El sistema no realiza diagnóstico clínico.

[API](API.md) · [Modelo de datos](BASE_DE_DATOS.md) · [Decisiones institucionales pendientes](LIMITACIONES_Y_PENDIENTES.md)
