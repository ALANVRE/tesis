# Guía de demostración con datos sintéticos

Utiliza PostgreSQL 17.12 desechable y un checkout independiente del SHA operativo `dab2d59a3755d7f4e86e15e4223ea153a2a671c5`. Prepara una cuenta administrativa y una estudiantil de ensayo. Introduce sus credenciales en una sesión privada. Usa un grupo ficticio y respuestas sintéticas. Reserva puertos distintos de los operativos.

## Preparación

1. Sigue la [instalación en un entorno desde cero](INSTALACION.md#a-desarrollo-desde-cero). Confirma el destino desechable, su etiqueta, los puertos privados y el prechequeo.
2. Prepara el administrador sintético por el mecanismo aislado. La interfaz permite consultar estudiantes y cambiar su grupo. Para crear la cuenta estudiantil inicial, utiliza la fixture documentada en la [aceptación sintética](PRUEBAS_ACEPTACION.md) o el patrón de aprovisionamiento de la [integración de API](../backend/test/app.e2e-spec.ts) en el destino desechable.
3. Usa perfiles de navegador separados para administrar y responder. Verifica HTTP 200 en frontend y 401 sin sesión en la API protegida. Custodia los archivos exportados dentro del ensayo.

## Recorrido

| Paso | Acción | Resultado |
| --- | --- | --- |
| 1. Inicio de sesión | Inicia sesión como administrador sintético. | Aparece el panel administrativo. |
| 2. Panel | Abre **Resumen de evaluaciones** y recorre el menú. | Los indicadores corresponden a los registros de ensayo. |
| 3. Estudiantes y grupos | Busca al estudiante, crea un grupo ficticio y usa **Editar grupo** para vincularlo. | La fila refleja el nuevo grupo. |
| 4. Asignaciones | Asigna CHASIDE al grupo y GHQ-28 al estudiante. Revisa el destinatario antes de confirmar. | Aparecen ambas asignaciones. |
| 5. Cuestionarios | Abre un borrador, modifica una instrucción permitida, revisa la vista previa y publica en la instancia desechable. Deja un cambio sustantivo de ejemplo en borrador. | Aparece la versión publicada y el sistema bloquea el cambio sustantivo. |
| 6. CHASIDE | En el perfil estudiantil elige CHASIDE, lee las instrucciones y completa los ítems con respuestas simuladas. | El progreso refleja las respuestas. Aplica el paso 8 antes de continuar. |
| 7. GHQ-28 | Vuelve al panel, inicia GHQ-28 y completa los ítems con opciones sintéticas. | Queda disponible la revisión de respuestas. |
| 8. Confirmación | En cada instrumento, elige **Confirmar y Enviar** y luego **Sí, finalizar**. Espera la confirmación. Si se pierde y la vista sigue abierta, reintenta el mismo envío. | El servidor confirma la recepción. El estudiante no ve puntuaciones. |
| 9. Resultados | Como administrador, filtra por instrumento y abre **Ver resultado** de los envíos ficticios. | Aparecen puntuaciones de ensayo y versión cuando corresponde. |
| 10. Exportación | Usa **Exportar página a Excel** y después **Imprimir o guardar PDF** desde el detalle. | Se genera XML compatible con Excel y PDF mediante impresión del navegador. |
| 11. Permisos | Comprueba que el estudiante carece de acceso a resultados administrativos y edición de versiones. Verifica que un perfil anónimo recibe rechazo en una ruta protegida. | Solo se autorizan operaciones del rol y las evaluaciones asignadas. |
| 12. Cierre de sesión | Usa **Cerrar sesión** en los dos perfiles. | Vuelve al login. La sesión local se limpia y la revocación individual de JWT sigue pendiente. |

Presenta las cifras como resultados de ensayo. Consulta los [manuales de administrador](MANUAL_ADMINISTRADOR.md) y [estudiante](MANUAL_ESTUDIANTE.md) para los textos de pantalla. CHASIDE es orientativo y la demostración de GHQ-28 carece de finalidad diagnóstica.

## Finalización

Registra el SHA, recorridos y resultado. Retira solo los procesos y recursos identificados como propios del ensayo conforme al [procedimiento aislado](INSTALACION.md). La demostración sintética conserva la separación del servicio operativo y del piloto institucional.
