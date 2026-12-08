# Interfaz de Evaluaciones ULEAM

> **Nota de vigencia.** El requisito de publicación descrito en esta bitácora ya se aplicó al entorno privado. Consultar el [estado vigente y los requisitos de arranque](../docs/MANUAL_TECNICO.md).

## Diagnóstico y orden de trabajo

La interfaz anterior combinaba el resumen y las acciones de cuestionarios en un mismo panel. La navegación solo ofrecía cuestionarios y resultados. El editor de preguntas escribía directamente en el catálogo vigente. Grupos y asignaciones ya tenían API, pero carecían de un flujo administrativo integrado. El estudiante ya contaba con progreso, navegación por teclado, revisión y reintentos. Esas funciones se conservaron. La exportación anterior componía la impresión mediante cadenas HTML y la tabla de resultados mezclaba agregados de la página visible con el total del servidor.

El trabajo se organizó en sistema visual y navegación, edición de instrumentos y trazabilidad, gestión de personas y grupos, experiencia estudiantil y resultados. Las capturas se generaron antes y después sobre PostgreSQL desechable. Las evidencias se guardaron fuera de Git.

## Sistema visual

Los tokens de `src/index.css` definen color, tipografía, bordes y superficies. La identificación usa el nombre de la universidad y un icono de libro para la aplicación. `Interface.tsx` concentra iconos, encabezados, estados vacíos, avisos y confirmaciones con `dialog`. Los módulos reutilizan los mismos estilos de campos, botones, tablas, paneles y estados.

`AdminLayout` incluye navegación adaptable y contraíble, sección activa, identidad verificada por el servidor y cierre de sesión. `StudentLayout` usa la misma identidad visual. El login muestra u oculta la contraseña y resuelve el destino según el rol otorgado por el servidor. Sigue usando JWT. SSO sigue deshabilitado.

## Uso administrativo

| Módulo | Flujo |
| --- | --- |
| Inicio | Indicadores de usuarios estudiantes, grupos, cuestionarios, asignaciones, intentos completados y resultados. Los resultados incluyen los históricos sin intento. La gráfica de estado usa el total de cuestionarios activos e inactivos. |
| Cuestionarios y banco de preguntas | Elegir CHASIDE o GHQ-28. Consultar la versión vigente. Abrir un borrador compartido, editar información o preguntas y guardar. Revisar la vista previa y el resumen antes de publicar. |
| Versiones | Consultar la versión vigente, fecha, responsable y diferencias. La línea base se identifica sin atribuirle una fecha o autor históricos. |
| Estudiantes | Buscar y paginar estudiantes, filtrar por grupo, modificar el grupo y consultar asignaciones o intentos completados con identidad trazable. |
| Grupos | Crear y editar grupos, buscar y consultar integrantes. |
| Asignaciones | Seleccionar cuestionario y destinatario individual o grupal. Confirmar altas y retiros. La API serializa altas concurrentes del mismo cuestionario. |
| Resultados y reportes | Buscar, filtrar por tipo o fechas y paginar. Consultar puntuaciones almacenadas por áreas, intereses, aptitudes o dimensiones, y ver la versión si existe. Exportar la página visible como XML para Excel. Imprimir el detalle seleccionado o guardarlo como PDF mediante el navegador. |
| Perfil | Consultar la identidad y el rol de la sesión vigente. |

La interfaz permite preparar en borrador cambios de enunciado, orden, clasificación, altas, retiros y opciones. El servidor bloquea su publicación sin aprobación institucional. Se pueden publicar los datos administrativos y correcciones de espaciado de enunciados. La duración de referencia se muestra para revisión. La vista previa usa memoria local del componente y carece de operaciones de inicio, guardado o envío. La carga masiva heredada fue retirada y responde HTTP 410 a administradores. La edición directa de instrumentos protegidos está restringida y se realiza desde el editor versionado. Para activar esta fase se requiere la migración `QuestionnairePublications1760000002000`, pendiente en la base persistente.

## Experiencia del estudiante

El panel lista la asignación vigente, duración de referencia e instrucciones. La experiencia de evaluación conserva el progreso, el conteo de preguntas, la navegación, la revisión, el modal de confirmación y el aviso ante fallos de red. Solo se informa el guardado después de la confirmación del servidor. Las respuestas se mantienen en memoria y un reintento usa el identificador del mismo intento. Los resultados quedan restringidos al perfil administrativo.

## Accesibilidad y límites

La interfaz usa etiquetas de formulario, estados anunciados, saltos al contenido, foco visible, navegación por teclado, diálogo nativo y preferencia de movimiento reducido. Las tablas anchas desplazan su contenedor. El objetivo es WCAG 2.2 AA. Hace falta una auditoría integral con lectores de pantalla y pruebas de contraste de la plataforma completa.

El alta general de cuentas, la exposición de resultados personales, la reanudación de intentos, la edición de la duración y las aprobaciones psicométricas requieren reglas institucionales. La exportación de Excel se limita a la página visible. El PDF usa impresión del detalle.

## Manuales ilustrados

[Manual del administrador](../docs/MANUAL_ADMINISTRADOR.md) · [Manual del estudiante](../docs/MANUAL_ESTUDIANTE.md)
