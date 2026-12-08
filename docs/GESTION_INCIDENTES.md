# Gestión de incidentes

Procedimiento propuesto para aprobación institucional. Las funciones indicadas son perfiles de responsabilidad, sin personas asignadas.

```mermaid
flowchart LR
    A["Detectar y registrar"] --> B["Clasificar y convocar"]
    B --> C["Contener y preservar"]
    C --> D["Investigar y erradicar"]
    D --> E["Recuperar y verificar"]
    E --> F["Cerrar y revisar lecciones"]
    B --> G["Evaluar comunicación y plazos"]
    C --> G
    G --> E
```

## Flujo de actuación

1. **Detección y registro.** Crear un identificador, registrar hora y zona, canal, síntoma, SHA, ámbito y acción inicial. Usar un sistema restringido. Evitar cuerpo de respuestas, tokens, contraseñas o nombres en el ticket.
2. **Clasificación.** Valorar confidencialidad, integridad, disponibilidad, categorías afectadas y alcance. Registrar qué hechos se conocen y qué hipótesis siguen abiertas. Designar una coordinación técnica, custodia de evidencia y responsable de comunicación.
3. **Contención y evidencia.** Aplicar medidas autorizadas y reversibles cuando sea viable. Conservar logs filtrados, hashes, marcas de tiempo, versiones y copias forenses privadas. Registrar fuente, custodio, accesos y transferencias. Preservar antes de sobrescribir. Separar copia original y material de análisis.
4. **Investigación y erradicación.** Determinar origen, ventana temporal, recursos, privilegios y alcance con análisis privado y de solo lectura. Reproducir únicamente en entorno sintético cuando sea necesario. Proponer la corrección y su verificación con autorización.
5. **Recuperación.** Aplicar el [procedimiento de recuperación](RESPALDO_Y_RECUPERACION.md). Confirmar identidad, prechequeo, datos, controles de acceso, escucha y disponibilidad. Registrar qué se recuperó, pruebas y riesgo restante.
6. **Comunicación.** La función de privacidad y jurídico verifica si el evento es una vulneración de datos, identifica a quién corresponde informar, el plazo aplicable, el contenido y quién puede aprobarlo. Mantener registro de cuándo se tuvo conocimiento y de cada notificación. Utilizar canales institucionales y comprobar si corresponde informar a la autoridad, a titulares u otros destinatarios previstos en la normativa aplicable.
7. **Evaluación posterior.** Registrar causa raíz confirmada o incertidumbre, controles fallidos, tiempos, impacto, decisiones, tareas, responsable y fecha de seguimiento. Actualizar el registro de riesgos y el plan de respuesta.

## Severidad y metas internas propuestas

| Nivel | Criterio | Meta de escalamiento interno | Coordinación propuesta |
| --- | --- | --- | --- |
| S1 crítica | Exposición plausible de respuestas psicológicas, pérdida grave de integridad, secretos privilegiados publicados o pérdida operativa extensa. | Inmediata, objetivo hasta 1 h desde detección. | Operación, seguridad, privacidad y representación institucional. |
| S2 alta | Cuenta comprometida, token robado con alcance incierto, caída relevante o fallo de recuperación de una copia. | Hasta 4 h desde detección. | Seguridad, operación y custodia de datos. |
| S3 media | Degradación reversible, error de configuración acotado o alerta que requiere investigación. | Dentro de un día hábil. | Operación o desarrollo, con consulta a seguridad. |
| S4 baja | Evento controlado sin impacto observado, tarea preventiva o intento fallido aislado. | Hasta tres días hábiles. | Operación. |

Los plazos internos organizan la respuesta y no sustituyen plazos legales. La función de privacidad debe verificar los textos vigentes y el hito que inicia el cómputo. Las fuentes oficiales se intentaron consultar el 7 de diciembre de 2026 y la red devolvió HTTP 403. La sección normativa de [Seguridad y privacidad](SEGURIDAD_Y_PRIVACIDAD.md) identifica los textos por cotejar. Mientras se determina la obligación legal, escalar de inmediato una exposición probable y conservar la cronología.

## Escenarios

| Escenario | Acción inicial y recuperación |
| --- | --- |
| Compromiso de credenciales | Escalar, preservar accesos, identificar alcance y bloquear el canal afectado si existe autorización. Coordinar rotación privada e invalidación de accesos dependientes. |
| Robo de JWT | Identificar cuenta, exposición y vigencia sin almacenar el token en un ticket. El logout local carece de revocación del token robado. Evaluar retirar permisos y el impacto de rotar de forma controlada la clave JWT. |
| Acceso indebido a resultados | Restringir de inmediato el canal expuesto con autorización. Identificar cuentas, datasets y posibles copias. Convocar a privacidad sin compartir evaluaciones en canales de soporte. |
| Alteración de registros | Preservar huellas de solo lectura y localizar última referencia confiable. Detener escrituras con autorización. Investigar en copia aislada y decidir recuperación después de verificar diferencias. |
| Pérdida de disponibilidad | Verificar puertos, procesos, PostgreSQL, capacidad y errores. Recuperar el SHA operativo si los datos permanecen compatibles. |
| Corrupción PostgreSQL | Preservar el volumen y evidencias. Evaluar el último respaldo recuperable con un clúster aislado y decidir con el responsable. |
| Pérdida del entorno Cloud | Inventariar los recursos conservados. Recuperar desde Git y copia externa, revalidar identidad y reconstruir servicios con autorización. |
| Publicación accidental de secretos | Limitar acceso con autorización, tratar los valores como comprometidos, rotarlos y preservar evidencia segura. Evaluar clones, logs y respaldos. |
| Fallo de actualización | Identificar etapa y SHA. Preservar estado, verificar compatibilidad y ejecutar retorno de código solo si el esquema lo permite. |
| Pérdida de respaldos | Comprobar custodia, copia externa y última recuperación. Escalar si se incumple el RPO o existe posible exposición del cifrado o su custodia. |
