# Lista de verificación para producción

Estado de referencia: Fase 7 en desarrollo privado. Cada entrada indica el alcance de la evidencia y la condición de cierre. Los elementos bloqueantes deben quedar resueltos y aprobados antes de procesar información real en producción.

| Área | Estado | Evidencia o criterio para cerrar |
| --- | --- | --- |
| Compilación y esquema | Cumplido y verificado | Compilación con lockfiles, cuatro migraciones, prechequeo que bloquea esquemas pendientes y recuperación sintética comprobada. Repetir en la infraestructura elegida. |
| Permisos de aplicación | Cumplido parcialmente | JWT y roles comprobados en backend. Definir alta, baja y revisión periódica de accesos, gestión de privilegios de operadores, revocación y auditoría de exportaciones. |
| Validación psicométrica | Bloqueante | Obtener dictamen de profesionales designados sobre CHASIDE, GHQ-28, redacción, clasificación, puntuación e interpretación autorizada. El sistema entrega puntuaciones, no diagnósticos. |
| Tratamiento de datos sensibles | Bloqueante | Autorizar finalidad y base jurídica, avisos, acceso por rol, derechos de las personas, responsabilidades y protección de resultados y exportaciones. Documentar evaluación institucional de impacto cuando corresponda. |
| Conservación y eliminación | Bloqueante | Aprobar plazos para cuentas, resultados, catálogos, logs y copias, procedimiento de eliminación segura y excepciones de conservación. Validar su ejecución en pruebas. |
| Infraestructura definitiva | Bloqueante | Confirmar operador, recursos, ubicación aprobada, segregación, actualizaciones, capacidad y red de administración. Ensayar con carga representativa. |
| HTTPS y perímetro | Bloqueante | Validar DNS, TLS, renovación, reglas de firewall, restricción de acceso y ausencia de exposición de PostgreSQL. Revisar transporte y roles de base. |
| Secretos y credenciales | Cumplido parcialmente | Existe configuración privada para desarrollo. Implementar custodia de producción, rotación, control de accesos al gestor y manejo de sesiones ante revocación o pérdida. |
| Respaldos externos | Cumplido parcialmente | Desarrollo conserva respaldo cifrado verificado; Fase 8.3 probó una restauración cifrada sintética. Implantar copias externas privadas, retención, control de acceso, cifrado y alertas de antigüedad en producción. |
| Recuperación ante desastre | Bloqueante | Fijar RPO y RTO, disponer de copia fuera de la instancia y practicar recuperación completa con responsables designados, incluyendo pérdida del anfitrión. |
| Monitoreo y registro | Pendiente | Implementar alertas, retención y acceso a métricas y logs con minimización de datos. Probar fallos de servicio, base, espacio, TLS y respaldos. |
| Gestión de incidentes | Bloqueante | Acordar canales, responsables, registro y respuesta a accesos no autorizados o pérdida. Probar el procedimiento con un ensayo antes de abrir el servicio. |
| Accesibilidad | Cumplido parcialmente | Hay revisión visual y recorridos de teclado. Completar auditoría WCAG 2.2 AA, lectores de pantalla, zoom, contraste y flujos completos. Definir aceptación institucional. |
| Riesgos de integridad | Pendiente | Revisar eliminación y reordenamiento de preguntas heredadas y concurrencia de reasignación con eliminación de grupos. Verificar mitigaciones y criterios de aceptación. |
| SSO institucional | No aplicable al perfil actual | El perfil utiliza autenticación local. Si pasa a ser requisito del piloto, exigir documentación oficial, integración autorizada y revisión de seguridad antes de habilitarlo. |
| Vite de desarrollo público | No aplicable | El despliegue candidato sirve archivos estáticos compilados. |
| Revisión para salida | Bloqueante | Revisar y firmar la evaluación técnica e institucional, cerrar los bloqueantes y registrar criterios de parada y regreso. |

## Procedimiento de revisión con lector de pantalla

En Fase 8.3 se revisaron los manuales, textos alternativos, enlaces y capturas en escritorio y móvil. En la sesión Linux no se encontró un lector instalado y compatible para una prueba de lectura real. Lo siguiente permite reproducirla en un puesto autorizado.

1. Preparar una instancia sintética y abrir cada manual renderizado en el navegador. Usar, por ejemplo, NVDA con Firefox en Windows, VoiceOver con Safari en macOS u Orca con Firefox en Linux. Registrar sistema, versiones del lector y navegador, resolución y fecha.
2. En cada manual, recorrer navegación por encabezados, enlaces, tablas e imágenes. Comprobar que el orden de lectura sigue los pasos, que cada imagen anuncia su texto alternativo y que pueden abrirse enlaces y capturas por teclado. Probar ampliación y móvil.
3. En la cuenta administrativa, iniciar sesión y comprobar que se anuncian etiquetas de formulario, errores, carga, encabezados de tablas, foco al abrir y cerrar un diálogo y estado de publicación bloqueada. Verificar que tras cerrar un diálogo el foco permite continuar.
4. En la cuenta estudiantil, iniciar una evaluación sintética y comprobar etiquetas de opciones, posición de pregunta, progreso, avisos de respuesta incompleta y confirmación. Probar un fallo recuperable y expiración controlada. Registrar cómo se anuncia el cambio al formulario de acceso.
5. Registrar resultado por paso, si existe una alternativa operable y el impacto de fallos. Completar medición de contraste y el resto de criterios WCAG con una auditoría específica. Las evidencias deben usar datos sintéticos.

[Propuesta de despliegue](DESPLIEGUE.md) · [Riesgos y pendientes](LIMITACIONES_Y_PENDIENTES.md) · [Índice del proyecto](../README.md)

## Evidencia de seguridad, privacidad y continuidad

Antes de un piloto con datos reales, registrar aprobación institucional del tratamiento, validación psicométrica, revisión jurídica de la normativa vigente y procedimientos de acceso, retención y notificación. La [evaluación de seguridad y privacidad](SEGURIDAD_Y_PRIVACIDAD.md) distingue controles existentes de medidas pendientes. Consignar el resultado del [plan de recuperación](RESPALDO_Y_RECUPERACION.md), el [mantenimiento](MANTENIMIENTO.md) y la [respuesta a incidentes](GESTION_INCIDENTES.md). Revisar y asignar el [riesgo crítico residual y los riesgos altos](MATRIZ_RIESGOS.md) antes de ampliar el alcance.

La publicación de Codex Cloud permanece aplazada para el entorno de desarrollo. Este pendiente es independiente de la aprobación del tratamiento institucional.
