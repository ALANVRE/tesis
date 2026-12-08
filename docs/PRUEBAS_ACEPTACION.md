# Pruebas de aceptación sintética

Ejecución del 7 de diciembre de 2026, hora de Ecuador, sobre `dab2d59a3755d7f4e86e15e4223ea153a2a671c5`. Se usaron PostgreSQL 17.12 desechable, una cuenta administrativa y una estudiantil sintéticas, asignaciones y resultados ficticios. NestJS escuchó en loopback con HOST nativo y Vite sirvió en un puerto de ensayo en loopback. Los scripts del navegador y las evidencias se guardaron fuera de Git. Se retiraron los recursos temporales propios al finalizar.

## Casos ejecutados

| Caso | Escenario y criterio | Observación | Resultado |
| --- | --- | --- | --- |
| P01 | Iniciar sesión con cada rol, consultar vistas autorizadas y cerrar sesión. | Chromium verificó login y navegación por rol, cierre administrativo y limpieza de sesión. E2E confirmó login con JWT, credenciales inválidas, token inválido o vencido y rol actual de la base. | Aprobado |
| P02 | Gestionar grupos y el vínculo del estudiante. Filtrar y paginar el directorio. | Chromium creó un grupo sintético, cambió su vínculo y comprobó búsqueda y páginas de 10 y 2 filas. E2E verificó transacción y reversión en el borrado de grupos. | Aprobado |
| P03 | Asignar cuestionario directamente y por grupo. | La interfaz verificó alta y retiro individual, asignación grupal, filtro y cursor en dos páginas de 20 y 6. E2E comprobó permisos y solicitudes concurrentes duplicadas. | Aprobado |
| P04 | Consultar catálogo, editar contenido autorizado y bloquear cambios sustantivos. | Chromium comprobó borrador, vista previa, publicación permitida, historial y diferencias CHASIDE. En GHQ-28 comprobó bloqueo del cambio sustantivo de opciones y desactivación y reactivación autorizadas. E2E verificó catálogo anterior, vigencia e inmutabilidad. | Aprobado |
| P05 | Presentar CHASIDE y operar respuestas por teclado. | Chromium comprobó inicio, progreso con teclado y vencimiento incompleto sin enviar. E2E comprobó entrega CHASIDE, cálculo por catálogo e identidad autenticada. | Aprobado |
| P06 | Presentar GHQ-28, validar respuestas y calcular la entrega. | Chromium recorrió los 28 ítems, mostró el estado incompleto y confirmó el envío. E2E comprobó puntuación y rechazo de respuestas inválidas y escenarios inactivos. | Aprobado |
| P07 | Interrumpir confirmación y reintentar el mismo envío. | Chromium simuló pérdida de la confirmación tras guardar y recuperó el mismo intento y resultado. E2E distinguió retorno idéntico, conflicto 409 con contenido distinto, concurrencia y reversión de un fallo. | Aprobado en el alcance de reintento implementado |
| P08 | Consultar resultados y exportarlos como admin. | Chromium generó XML de la página visible y PDF del detalle mediante impresión. E2E comprobó paginación, orden y exclusión de respuestas crudas de la proyección administrativa. | Aprobado |
| P09 | Denegar acceso sin sesión, por rol incorrecto y sin asignación. | E2E confirmó 401/403 y pertenencia. Chromium comprobó los códigos 410/403/401 de la carga masiva retirada y 403/401 de edición protegida. | Aprobado |
| P10 | Vencimiento de sesión e interrupción permitida. | Chromium verificó retorno al login tras vencer la sesión y ausencia de respuestas persistidas en almacenamiento web. La aplicación permite reintento del envío desde el flujo vigente. La reanudación general tras cerrar o recargar queda fuera del alcance implementado. | Aprobado en el alcance implementado |
| P11 | Navegación móvil y teclado. | Chromium comprobó 360, 390, 768, 1024, 1440 y 1920 px, foco inicial de login, menú, Escape, foco de confirmación y navegación por preguntas. | Aprobado para los recorridos ensayados |
| P12 | Compatibilidad de arranque, HOST, CORS y migraciones. | Integración desechable verificó migración única, preservación de registros sintéticos, reversión e incompatibilidades. HOST cubrió bind válido, inválido, puerto ocupado, CORS y arranque rechazado con esquema pendiente. | Aprobado |

**Límites:** la aceptación abarca los recorridos sintéticos y los permisos actuales. La auditoría con lectores de pantalla, la capacidad bajo carga institucional, la validación psicométrica, la revocación individual y el retorno íntegro de configuración Cloud conservan los estados de la [auditoría](AUDITORIA_FINAL.md). El usuario estudiante no tiene un listado de puntuaciones personales en esta versión.

## Resultados reproducibles

| Verificación | Resultado | Comando |
| --- | --- | --- |
| Jest unitario | 114 de 114, 17 suites | Desde backend, `npm test -- --runInBand` |
| Jest integración | 57 de 57, 2 suites y PostgreSQL desechable | Desde backend, `npm run test:e2e -- --runInBand` |
| HOST | 13 de 13, base aislada sin publicar puertos | Desde backend, `npm run test:e2e:host` |
| Compilaciones | Backend y frontend correctos | `npm run build` en cada componente |
| Tipado y lint | Ambos correctos | Backend tsc --noEmit, ESLint sin --fix. Frontend tsc -b y npm run lint. |
| Chromium | Casos P01–P11 según evidencia indicada | Script aislado y capturas sintéticas fuera de Git |

Los logs y la evidencia visual de esta ejecución se conservaron en el directorio de trabajo separado `/workspace/scratch/tesis-fase85/`. Los navegadores se cerraron y los puertos de ensayo se liberaron. Las verificaciones no reiniciaron los procesos operativos.
