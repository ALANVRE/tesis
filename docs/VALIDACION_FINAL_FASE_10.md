# Validación final de cuestionarios y seguridad de la demostración

**Dictamen: preparado con condiciones pendientes.** Se ensayó el candidato de Fase 10.4.1 en procesos aislados y PostgreSQL desechable. Quedan pendientes el respaldo verificado del destino, el control de promoción en las consolas, la aceptación alojada por el propietario y su autorización de publicación. El alcance sigue siendo una demostración académica privada con datos sintéticos.

## Hallazgos y correcciones

- El historial del navegador podía sacar al estudiante de una evaluación sin pasar por los controles de salida. El router ahora bloquea transiciones Atrás y Adelante desde un intento con cambios pendientes. Los enlaces internos y el cierre de sesión mantienen su confirmación. La advertencia nativa cubre recarga y cierre de pestaña cuando Chromium la permite.
- Si la sesión de invitación expiraba mientras la interfaz seguía abierta, el usuario podía conservar la vista hasta volver a solicitar un documento. La pasarela indica al navegador el vencimiento y rechaza cada nueva llamada sin invitación válida. El cliente oculta la vista y limpia la sesión. La caché de navegación obliga a recuperar un documento actualizado. El navegador puede retrasar temporizadores en segundo plano; el servidor mantiene la comprobación de autorización en cada solicitud.
- Las rutas heredadas podían escribir sobre una participación en modo de compatibilidad, o entregar sin usar la revisión de progreso. Las escrituras se coordinan con el mismo bloqueo por estudiante y cuestionario. Con el flujo desactivado, una participación gestionada queda en pausa para escritura. Con el flujo habilitado, la entrega debe usar la revisión guardada cuando corresponda.
- Los resultados históricos sin `attemptId` conservaron su referencia nula. Los historiales con varios intentos abiertos conservan todos los intentos y requieren una resolución administrativa explícita. La migración conserva claves foráneas y restricciones únicas. Las cuatro migraciones anteriores permanecen intactas.

## Evidencia de la validación

| Suite o ensayo | Resultado |
| --- | --- |
| Backend unitario | 137 pruebas |
| Backend integración | 62 pruebas |
| HOST y bloqueo de arranque | 13 pruebas |
| Pasarela, incluido Chromium del código fuente | 10 pruebas |
| Chromium del artefacto privado | 1 prueba |
| Chromium del recorrido, historial y conflicto entre dispositivos | 1 prueba |
| Chromium de JWT e invitación | 2 pruebas |
| Total de pruebas contadas | 226 |
| Compilaciones, TypeScript, ESLint y diff | Satisfactorios |
| TLS y demostración | Certificado y hostname comprobados, rechazo de CA y nombre incorrectos, acceso directo 403 y API sin JWT 401 |
| PostgreSQL 17.12 | libc, ICU y builtin C.UTF-8; base vacía, esquema anterior y restauración sintética; cinco migraciones y cero pendientes |
| Retorno independiente | Nuevo proceso NestJS con la bandera en cero y el esquema de cinco migraciones. El flujo nuevo devolvió 404, el anterior 200 y el inventario de resultado, progreso y autorización mantuvo la misma huella. |

El ensayo de JWT dejó transcurrir los 60 segundos de vigencia configurados y obtuvo 401 del backend en un guardado. Se adelantó la expiración del servidor respecto al reloj de la vista de prueba para observar el rechazo real de la petición. El ensayo de invitación utilizó una sesión HTTPS firmada y expirada por tiempo real. El acceso al documento y a la API privada fue bloqueado. Tras autenticarse de nuevo se conservó el mismo intento y solo las respuestas confirmadas.

La prueba de recorrido cubrió guardado y salida, Atrás y Adelante con aviso, recarga, cierre de pestaña, cierre de sesión, conflicto entre dos contextos y reintento al perder una respuesta HTTP. Las pruebas de integración cubrieron guardado concurrente con finalización, publicación simultánea, asignaciones individuales y grupales, retiro, reasignación y autorización de un solo uso. Las pruebas unitarias cubren puntuación, respuestas opcionales y formularios sin puntuación ni plazo obligatorio.

### Carga de la segunda validación

Se repitió el ensayo local con 5 y 15 estudiantes concurrentes sobre 10 y 60 preguntas. El p95 de guardado fue 27 y 36 ms; el de reanudar, 21 y 29 ms; el de finalizar, 27 y 34 ms; y el de seguimiento, 4 y 6 ms. Se confirmaron 80 escrituras sin errores HTTP, con 6 y 11 conexiones observadas y RSS final de 124.920 y 155.980 KiB. No se midió la capacidad de los planes gratuitos.

## Documentos y custodia

- [Auditoría 9.6 y riesgos residuales](AUDITORIA_DEPENDENCIAS_FASE_96.md).
- [Actualización coordinada, respaldo y retorno](ACTUALIZACION_DEMO_FASE_10.md).
- [Modelo, API y manuales de Fase 10](FASE_10_CUESTIONARIOS.md).
- El respaldo local de entrada comprende los 45 archivos, incluidos los nuevos. SHA-256 `8614df1f5fa8d3f1c9998c5e593f877974bbb7806540e08f4277492fdf2328ef`. Está custodiado fuera del repositorio.
- Git conserva el SHA base `7f554ebf32e13341642db23093558199bc570e81`. La validación no publicó código, configuraciones ni datos.
