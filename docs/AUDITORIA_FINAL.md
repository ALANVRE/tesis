# Auditoría final de preparación para la aceptación

Repositorio ALANVRE/tesis. Alcance técnico y documental sobre `dab2d59a3755d7f4e86e15e4223ea153a2a671c5`, en el checkout aislado de Fase 8.4. Revisión del 7 de diciembre de 2026, hora de Ecuador. La aceptación evaluada corresponde al prototipo privado y al recorrido sintético. El servicio activo se comprobó mediante HTTP y consultas de solo lectura. Los ensayos con escrituras utilizaron PostgreSQL desechable.

## Estado por control

**IMPLEMENTADO** exige evidencia en código, esquema, pruebas o ejecución pertinente. **PARCIAL** indica cobertura limitada o alcance incompleto. **NO IMPLEMENTADO** significa ausencia de un mecanismo en el alcance inspeccionado. **NO VERIFICADO** significa evidencia insuficiente para probar el requisito. Los códigos A y T enlazan esta auditoría con la [trazabilidad](MATRIZ_TRAZABILIDAD.md) y [las pruebas](PRUEBAS_ACEPTACION.md).

| ID | Control | Estado | Evidencia y riesgo residual |
| --- | --- | --- | --- |
| A01 | JWT y RBAC | IMPLEMENTADO | HS256, firma, vencimiento, emisor y audiencia, cuenta y rol actuales. E2E valida token emitido, expirado e inválido. Riesgo de custodia de tokens y cuentas. |
| A02 | Autorización por rol, destino y propietario | IMPLEMENTADO | Guards, asignaciones efectivas y servicio de intentos. Integración valida 401, 403, permisos y pertenencia. El rol administrativo sigue concentrando facultades. |
| A03 | Revocación individual de sesión | NO IMPLEMENTADO | Logout limpia sesión local; estrategia verifica vigencia, existencia y rol. Falta revocación individual. Un token sustraído puede seguir vigente. |
| A04 | Resistencia a intentos repetidos | PARCIAL | Hash bcrypt y mensajes genéricos. Se verifican credenciales y se ocultan detalles. No se encontró limitador por cuenta u origen en el código de login o bootstrap. Los controles externos quedan sin verificar. |
| A05 | Auditoría de accesos y exportaciones | NO IMPLEMENTADO | El filtro registra errores técnicos de servidor. La exportación XML y la impresión se ejecutan en cliente sin un evento de auditoría persistente comprobado. |
| A06 | Acceso a datos psicológicos | PARCIAL | Resultados paginados solo admin; la proyección excluye respuestas crudas, confirmada por E2E. El estudiante recibe recibo de su propio envío sin listado de puntuaciones. La base, exportaciones y cuentas administrativas conservan exposición residual. |
| A07 | Validación de entrada | IMPLEMENTADO | DTO, rechazo de propiedades adicionales, pipes y validadores de dominio. Pruebas de credenciales, filtros y respuestas inválidas. |
| A08 | CHASIDE y GHQ-28, integridad de fórmulas | IMPLEMENTADO | Fórmulas, catálogo y código de puntuación intactos frente al SHA base. Casos automatizados de ambos instrumentos y recorrido sintético. Validez psicométrica independiente pendiente. |
| A09 | Versiones publicadas y catálogos | IMPLEMENTADO | Historial, restricciones, disparadores y regresión de publicación, edición de borradores y preservación de catálogos previos. Las decisiones de cambios sustantivos requieren revisión institucional. |
| A10 | Intentos e idempotencia | IMPLEMENTADO | Transacciones, bloqueo, unicidad, validación del propietario y reintento idéntico. Integración cubre concurrencia, reversión y conflicto de cambios. No existe reanudación general ni borrador persistente de respuestas del estudiante. |
| A11 | Migraciones y prechequeo | IMPLEMENTADO | El proceso falla con esquema incompatible o pendientes. `synchronize=false` y `migrationsRun=false`. E2E verifica reversión y migraciones explícitas. Queda riesgo operacional de un cambio futuro. |
| A12 | Respaldos y recuperación | PARCIAL | Existe un respaldo cifrado externo y restauración aislada previa confirmada por el propietario. Quedan por aprobar frecuencia, custodia institucional, RPO/RTO y ensayo periódico. En Fase 8.5 no se creó ni restauró un respaldo real. |
| A13 | HOST y CORS | IMPLEMENTADO | 13 pruebas HOST, origen permitido y denegado, escucha privada observada y HTTP del candidato. CORS actúa en el navegador. HTTPS institucional y control de red de producción siguen fuera del entorno probado. |
| A14 | Dependencias y vulnerabilidades | PARCIAL | Lockfiles y análisis `npm audit --omit=dev --json` reproducible. Hay avisos críticos, altos y moderados pendientes de triaje. La alcanzabilidad de cada aviso queda sin verificar. |
| A15 | Rendimiento | PARCIAL | Paginación y consultas cubiertas por E2E. La evidencia histórica de Fase 6 es sintética, con su carga y hardware. En esta auditoría no se ejecutó una prueba de capacidad institucional. |
| A16 | Accesibilidad y móvil | PARCIAL | Recorridos de teclado y diseño adaptable en Chromium. Auditoría completa de accesibilidad, tecnologías asistivas y conformidad de producción pendientes. |
| A17 | Normativa y decisiones ULEAM | NO VERIFICADO | Consultas a los portales oficiales bloqueadas. No hay evidencia de aprobación jurídica, institucional o psicométrica aportada para esta fase. |
| A18 | Retorno y publicación de configuración Cloud | NO VERIFICADO | Fase 8.3.6 aplazada por el propietario. Ensayos de envoltorios, retorno íntegro y publicación pendientes. El aplazamiento permite continuar el trabajo documental. |

Fuentes de código y pruebas: [estrategia JWT](../backend/src/auth/strategies/jwt.strategy.ts), [guards](../backend/src/auth/guards), [arranque](../backend/src/main.ts), [servicio de intentos](../backend/src/resultados/evaluation-attempts.service.ts), [proyección de resultados](../backend/src/resultados/resultados.service.ts), [exportación](../frontend/src/pages/Resultados.tsx), [pruebas de API](../backend/test/app.e2e-spec.ts), [migraciones](../backend/test/database-migrations.e2e-spec.ts), [HOST](../backend/test/host/listen.test.cjs) y [mediciones históricas](../backend/RENDIMIENTO.md).

## Hallazgos priorizados

| Severidad | Hallazgo | Tratamiento propuesto |
| --- | --- | --- |
| Crítica | R16 de Fase 8.4 permanece abierto: tratamiento real de datos sin evidencia de aprobación jurídica, institucional y psicométrica. | Condicionar piloto real y producción a las decisiones documentadas por la ULEAM, con medidas de privacidad probadas. |
| Crítica según herramienta, exposición sin verificar | El análisis productivo de backend identifica `cross-spawn` 7.0.6 y `proxy-addr` 2.0.7 como paquetes con severidad máxima crítica. | Identificar rutas de dependencia, contrastar avisos y versiones, determinar alcance de ejecución y ensayar mitigaciones antes de exponer el sistema. [Aviso de cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) · [Aviso de proxy-addr](https://github.com/advisories/GHSA-jqcg-44mw-7w3h) |
| Alta | Persistencia de tokens hasta caducidad y ausencia de limitación de tasa explícita en el código de login. | Diseñar revocación y control de intentos en API o proxy con pruebas de permisos y recuperación de cuentas. |
| Alta | Concentración de datos psicológicos en el rol administrativo y falta de auditoría verificable de consultas y exportaciones. | Separar funciones y aprobar custodia, registro mínimo, revisión periódica y respuesta a incidentes. |
| Alta | Dependencias marcadas de severidad alta en backend y frontend. El navegador y el backend tienen superficies distintas. | Revisar rutas reales de importación y configuración por paquete. Probar cambios autorizados en un entorno aislado y conservar ambos lockfiles. |
| Alta | Cotejo normativo, validación psicométrica, continuidad institucional, TLS y accesibilidad completa pendientes. | Obtener evidencia primaria, responsables, criterios de aceptación y resultados de ensayo. |
| Alta y media | Riesgo de reasignación concurrente con borrado de grupo y de borrado heredado de pregunta con renumeración separada. | Caracterizar ambos flujos, acordar intervención técnica y mantener las restricciones de edición. |
| Media | Persistencia y retorno íntegro de la configuración Cloud sin verificar. | Mantener la decisión de aplazamiento. |

### Dependencias

Corte de `npm audit --omit=dev --json`, con los lockfiles existentes y sin aplicar correcciones. El resumen cuenta paquetes afectados, incluidos efectos transitivos. Los conteos de ambos componentes pueden solaparse.

| Componente | Crítica | Alta | Moderada | Total |
| --- | ---: | ---: | ---: | ---: |
| Backend | 2 | 7 | 5 | 14 |
| Frontend | 0 | 8 | 0 | 8 |

Entre las dependencias directas marcadas figuran `@nestjs/platform-express` 11.1.19, `axios` 1.17.0 y `typeorm` 0.3.28 en backend, y `axios` 1.15.2, `postcss` 8.5.10 y `react-router-dom` 7.14.2 en frontend. El resultado no acredita explotación ni la ejecutabilidad de cada aviso. Mantener evidencia del análisis y reevaluar antes de cualquier cambio de exposición.

## Verificación normativa

El 7 de diciembre de 2026, hora de Ecuador, los cuatro enlaces primarios facilitados y el portal de ULEAM devolvieron **403 durante CONNECT en el proxy**. No se recibió el cuerpo de los documentos. Las referencias quedan consignadas para cotejo, sin sustitución por fuentes secundarias ni atribución de artículos, obligaciones concretas o plazos no verificados.

| Fuente primaria | Verificación pendiente |
| --- | --- |
| [Ley Orgánica de Protección de Datos Personales](https://www.gob.ec/sites/default/files/regulations/2025-01/01%20Ley%20Org%C3%A1nica%20de%20Protecci%C3%B3n%20de%20Datos%20Personales.pdf) | Texto vigente, base jurídica, tratamiento de categorías sensibles, derechos y responsabilidades. |
| [Reglamento General de la LOPDP](https://www.gob.ec/sites/default/files/regulations/2025-01/02%20Reglamento%20General%20a%20la%20Ley%20Org%C3%A1nica%20de%20Protecci%C3%B3n%20de%20Datos%20Personales_0.pdf) | Alcance, obligaciones operativas y condiciones reglamentarias aplicables. |
| [Marco normativo SPDP](https://www.spdp.gob.ec/marco-normativo/) y [resoluciones SPDP](https://www.spdp.gob.ec/resoluciones/) | Vigencia y aplicabilidad de las disposiciones sobre incidentes, evaluación de impacto, seguridad y transferencias. |
| [Portal ULEAM](https://www.uleam.edu.ec/) | Requisitos oficiales aplicables al proyecto, autoridad competente, responsables y aprobación del uso de instrumentos y datos. |

La revisión **jurídica** debe comprobar textos vigentes, destinatarios y plazos de notificación, derechos y base de tratamiento. Los **controles técnicos** observados limitan accesos y protegen integridad, con las brechas del cuadro anterior. La ULEAM debe tomar las **decisiones institucionales** sobre finalidad, conservación, permisos, evaluación psicométrica, información a titulares, encargos, transferencias y aprobación del piloto. CHASIDE tiene alcance orientativo y GHQ-28 produce puntuaciones de salud general que requieren interpretación profesional.
