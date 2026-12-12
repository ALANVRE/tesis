# Manual del administrador

**Sistema de Evaluaciones ULEAM · Manual de usuario**  
**Versión documentada:** Fase 7, commit `6823b658818297958824d2d652ae56ef0e8bd478`  
**Público destinatario:** personal autorizado con rol de administrador  
**Objetivo:** consultar y gestionar las evaluaciones, sus destinatarios y los resultados desde la interfaz web.

Las capturas muestran una instancia desechable con cuentas y registros sintéticos. El emblema de libro que aparece en ellas pertenece a la interfaz.

## 1. Acceso y navegación

1. Abra en un navegador la dirección facilitada por el responsable del servicio. Tenga a mano el correo y la contraseña de una cuenta administrativa autorizada.
2. Complete **Correo electrónico** y **Contraseña**. El botón con icono de ojo permite mostrar u ocultar la contraseña. En equipos compartidos manténgala oculta.
3. Seleccione **Iniciar sesión**. Mientras se comprueba la cuenta, verá **Verificando…**. El acceso correcto abre **Resumen de evaluaciones**.
4. Use el menú lateral para cambiar de sección. En móvil, abra el menú desde el encabezado y ciérrelo después de navegar. El área de **Perfil** permite consultar la identidad y el rol de la cuenta.

![Pantalla de inicio de sesión con campos de correo y contraseña vacíos](imagenes/estudiante/acceso.png)

![Resumen de evaluaciones con indicadores y menú lateral administrativo](imagenes/administrador/dashboard.png)

El resumen muestra estudiantes, grupos, cuestionarios, asignaciones, evaluaciones completadas y resultados. Cada evaluación completada se vincula a un intento. El total de resultados puede incluir registros históricos. Estos indicadores y la actividad reciente son de consulta.

![Dashboard en un ancho móvil con el menú abierto](imagenes/administrador/menu-movil.png)

## 2. Estudiantes y grupos

### Consultar estudiantes

1. Abra **Estudiantes**. Escriba un nombre o correo en **Buscar estudiante**. Use **Grupo** para limitar a **Todos**, **Sin grupo** o un grupo concreto.
2. Recorra las páginas con **Anterior** y **Siguiente**. Al cambiar el filtro, se vuelve a la primera página.
3. En la fila deseada, abra **Evaluaciones** para revisar las asignaciones y los intentos completados identificables. Use **Cerrar detalle** para volver al listado.

### Cambiar el grupo de un estudiante — modifica datos

1. En la fila, seleccione **Editar grupo**.
2. En **Actualizar grupo**, elija el nuevo grupo o **Sin grupo** para desvincular.
3. Pulse **Guardar grupo** y compruebe que se actualizó la fila. Cambiar el grupo puede cambiar qué evaluaciones están disponibles. La pantalla se limita a consultar estudiantes y editar su grupo.

![Listado de estudiantes sintéticos con búsqueda, filtro de grupo y acciones por fila](imagenes/administrador/estudiantes.png)

### Consultar, crear o editar grupos

1. Abra **Grupos**. Use **Buscar grupo** y **Ver integrantes** en la tarjeta. La consulta no cambia los vínculos.
2. Para modificar datos, elija **Crear grupo** o **Editar**. Complete **Nombre** y, si corresponde, **Descripción**. La interfaz admite hasta 120 caracteres en el nombre.
3. Pulse **Revisar cambios**, lea el diálogo y elija **Confirmar**. Verifique la tarjeta actualizada. **Cancelar** en el diálogo vuelve al formulario. Si desea cerrarlo sin guardar, use **Cancelar** en el formulario. La vista no ofrece eliminación de grupos, aunque existe una operación administrativa documentada en la API.

![Tarjetas de grupos con acciones Ver integrantes y Editar](imagenes/administrador/grupos.png)

## 3. Asignaciones individuales y grupales

1. Abra **Asignaciones** y seleccione **Cuestionario**. Aparecen dos listas separadas, por grupos y estudiantes, con controles de filtro y paginación. Puede consultar ambas sin modificar datos.
2. Para asignar, elija **Asignar a** → **Grupo** o **Estudiante**, y seleccione **Destinatario**. Al elegir estudiantes puede usar **Buscar destinatario** y **Anterior** o **Siguiente** para localizarlo.
3. Seleccione **Revisar asignación**, verifique el destinatario y confirme con **Asignar**. Compruebe que aparece en la lista correspondiente.
4. Para retirar, localice la fila, pulse **Retirar** y confirme. Se retira esa asignación. El acceso puede continuar si existe otra asignación válida.

![Formulario de asignación y listas de destinatarios sintéticos](imagenes/administrador/asignaciones.png)

## 4. Cuestionarios y bancos de preguntas

Abra **Cuestionarios** o **Banco de preguntas** y elija el instrumento. El editor indica el nombre, la versión vigente y la duración de referencia. Sus secciones son **Información general**, **Preguntas**, **Vista previa** y **Versiones**.

![Listado administrativo de los instrumentos CHASIDE y GHQ-28](imagenes/administrador/cuestionarios.png)

| Instrumento | Qué se consulta en Preguntas |
| --- | --- |
| **CHASIDE** | 98 preguntas. Cada ítem muestra enunciado, área, clasificación de interés o aptitud y las opciones vigentes Sí y No. |
| **GHQ-28** | 28 preguntas. Cada una muestra su dimensión y cuatro opciones, con las puntuaciones de posición vigentes como referencia. |

![Editor CHASIDE con clasificación y enunciado de la pregunta seleccionada](imagenes/administrador/chaside.png)

![Editor GHQ-28 con dimensión y opciones de la pregunta](imagenes/administrador/ghq28.png)

### Trabajar con un borrador — modifica el borrador

1. Pulse **Crear borrador** para abrir uno o recuperar el compartido para ese instrumento.
2. En **Información general**, puede editar **Nombre**, **Descripción**, **Instrucciones para estudiantes** y **Disponibilidad**. El tiempo mostrado es de referencia.
3. En **Preguntas**, puede seleccionar un ítem y preparar cambios de enunciado, área o dimensión, clasificación en CHASIDE, opciones y orden. **Añadir pregunta**, **Subir**, **Bajar** y **Retirar del borrador** afectan el borrador. El enunciado y las opciones deben tener texto; el servidor comprueba cantidad y opciones distintas.
4. Pulse **Guardar borrador** y espere el aviso de guardado. Si otra sesión cambió el borrador, recargue y revise la versión actual antes de volver a editar.

### Vista previa, comparaciones y publicación

1. Abra **Vista previa**. Use **Anterior** y **Siguiente** para revisar los ítems. La vista no inicia intentos ni envía resultados.
2. Use **Comparar el borrador con la versión vigente** para revisar diferencias. En **Versiones** puede consultar publicaciones anteriores y sus comparaciones, junto con la fecha y responsable cuando existen. La versión 0 es una línea base histórica.
3. **Publicar cambios** modifica la versión disponible. Solo proceda con metadatos permitidos, disponibilidad o ajustes de espaciado de enunciados. Guarde primero, revise la vista previa, pulse **Publicar cambios** y después **Confirmar publicación**. Compruebe el aviso de versión publicada y la aparición en **Versiones**.
4. Si aparece **Publicación bloqueada**, lea los motivos. Las reescrituras, cambios de orden, opciones y clasificación, altas y retiros de preguntas pueden permanecer en borrador, pero requieren autorización institucional y el sistema impide publicarlos.

![Vista previa de cuestionario con navegación por preguntas](imagenes/administrador/vista-previa.png)

![Historial sintético con línea base y versión publicada](imagenes/administrador/versiones.png)

![Aviso de publicación bloqueada ante un cambio sustantivo de opciones](imagenes/administrador/publicacion-bloqueada.png)

## 5. Resultados y exportaciones — consulta

1. Abra **Resultados**. Complete cuando corresponda **Buscar estudiante**, **Instrumento**, **Desde** y **Hasta**. Pulse **Aplicar filtros** o **Limpiar filtros** para restaurar la consulta.
2. Cambie de página con **Anterior** o **Siguiente**. Use **Ver resultado** para abrir el detalle de puntuaciones y **Cerrar detalle** para regresar a la tabla.
3. **Exportar página a Excel** descarga XML compatible con Excel de la página visible. Para PDF, use **Imprimir o guardar PDF** en el detalle y seleccione la opción PDF del navegador. Una descarga o impresión conserva información sensible y debe seguir las reglas de acceso de la institución.

![Detalle de resultado sintético con puntuaciones y acción de impresión](imagenes/administrador/resultados.png)

![Aviso de validación cuando Hasta es anterior a Desde](imagenes/administrador/fechas-invalidas.png)

## 6. Mensajes, accesibilidad y cierre

| Situación | Qué hacer |
| --- | --- |
| **No se pudo iniciar sesión** | Revise la cuenta autorizada y vuelva a intentar. Si persiste, comuníquese con soporte sin enviar su contraseña. |
| **Cargando…** o **Cargando cuestionario…** | Espere el final de la consulta. Ante un error persistente, vuelva al listado o verifique la conexión. |
| **La fecha final debe ser igual o posterior a la inicial** | Corrija Desde o Hasta antes de volver a aplicar el filtro. |
| **Tienes cambios sin guardar** o conflicto de borrador | Guarde los cambios permitidos; si otra sesión modificó la revisión, recargue antes de editar. |
| **Publicación bloqueada** | Revise las diferencias y conserve el cambio como borrador o restablezca los campos que lo bloquean. |
| Permiso insuficiente o regreso a **Iniciar sesión** | Verifique que su cuenta tenga rol administrativo y que la sesión siga vigente. |

![Mensaje visible de inicio de sesión no confirmado, sin credenciales en el formulario](imagenes/estudiante/acceso-error.png)

![Indicador de carga en una consulta administrativa sintética](imagenes/administrador/carga.png)

Use **Tab** y **Mayús+Tab** para avanzar y retroceder entre controles y **Enter** o **Espacio** según el control para activarlo. Observe el foco visible, las etiquetas y los avisos de estado. En móvil, desplace el contenedor de una tabla si necesita ver más columnas; puede ampliar el navegador para mejorar legibilidad. Se verificaron teclado, diálogo de confirmación y tamaños de pantalla con Chromium. La prueba con lector de pantalla y la auditoría completa de WCAG 2.2 AA están pendientes. Consulte el [procedimiento de revisión con lector de pantalla](CHECKLIST_PRODUCCION.md#procedimiento-de-revisión-con-lector-de-pantalla).

Cuando termine, pulse **Cerrar sesión** y compruebe que vuelve a **Iniciar sesión**. No comparta credenciales ni copie capturas o exportaciones reales a canales no autorizados. Si una sesión se pierde, los cambios del editor que aún no se guardaron pueden perderse.

## 7. Preguntas frecuentes y límites

- **¿Puedo crear cuentas de estudiante aquí?** La vista administrativa permite consultar las cuentas existentes y cambiar su grupo. El alta general queda fuera de la interfaz.
- **¿Puedo publicar una reescritura del instrumento?** No está disponible. Puede preparar un borrador para revisión institucional; la publicación está protegida.
- **¿Excel exporta todos los resultados?** Exporta la página visible. Compruebe los filtros y la página antes de descargar.
- **¿Las puntuaciones equivalen a un diagnóstico clínico?** No. Son cálculos de los instrumentos en el software. La interpretación institucional requiere validación profesional.
- **¿Puedo volver a una versión anterior desde el historial?** Puede consultarla y compararla. La interfaz carece de restauración automática de versiones.

## 8. Glosario

| Término | Significado |
| --- | --- |
| Asignación | Vínculo individual o grupal que habilita una evaluación activa. |
| Borrador | Propuesta compartida de edición, distinta de la versión vigente. |
| Publicación | Versión registrada del cuestionario que pasa a estar vigente mediante el flujo autorizado. |
| Intento | Registro del inicio de una evaluación, ligado al catálogo que vio el estudiante. |
| Resultado histórico | Registro conservado con sus puntuaciones originales. Puede preceder al registro de intentos. |

[Manual del estudiante](MANUAL_ESTUDIANTE.md) · [Índice del proyecto](../README.md)

## Cuestionarios personalizados y seguimiento

Este recorrido requiere la activación coordinada de [Fase 10](FASE_10_CUESTIONARIOS.md).

1. En **Cuestionarios**, abre el constructor de personalizados. Completa el título, las instrucciones y los campos de configuración. Si necesitas un vencimiento, define la duración en minutos.
2. Agrega selección única, selección múltiple, escala Likert, Sí/No o respuesta abierta. Configura obligatoriedad, opciones y puntuaciones aplicables. Usa los controles de orden para subir o bajar la pregunta con teclado y duplica preguntas cuando corresponda.
3. Guarda el borrador y comprueba en la vista previa lo que verá el estudiante. Si hay otra publicación, consulta la versión utilizada para comparar el contenido. Ante un mensaje de revisión desactualizada, recarga antes de hacer más cambios.
4. Publica el borrador y activa el cuestionario. Después, crea una asignación directa o grupal en **Asignaciones**. La desactivación o el retiro de acceso impide guardar y finalizar durante la restricción; se conserva el historial.
5. En **Seguimiento**, filtra por identificadores de estudiante, grupo o cuestionario, estado y fechas. Consulta las cantidades, el progreso y el historial de intentos por participación. **Resultados** muestra el resumen de puntuación cuando el cuestionario calcula puntos.
6. Si un intento terminó o se agotó, puedes autorizar uno nuevo desde el historial explicando el motivo. La autorización se usa una sola vez y el resultado anterior se conserva. Si hay un conflicto histórico, revisa los intentos listados antes de seleccionar el que corresponde.

Los controles de publicación de CHASIDE y GHQ-28 conservan sus restricciones institucionales. Usa exclusivamente registros ficticios en la demostración.

Durante un retorno compatible, las participaciones ya gestionadas conservan su historial y quedan en pausa para escritura por las rutas antiguas. Consulta el [procedimiento de actualización y retorno](ACTUALIZACION_DEMO_FASE_10.md#retorno-con-cinco-migraciones).
