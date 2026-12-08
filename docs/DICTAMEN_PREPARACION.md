# Dictamen de preparación

Evaluación técnica y documental del candidato `dab2d59a3755d7f4e86e15e4223ea153a2a671c5`. La conformidad de software se sustenta en las pruebas de aceptación y en los controles del entorno privado. Las aprobaciones y condiciones de uso requieren decisión institucional separada.

| Ámbito | Dictamen | Condiciones |
| --- | --- | --- |
| A. Preparación técnica del prototipo | **Acreditada dentro del entorno privado ensayado** | Construcción, pruebas, migraciones, roles, integridad de intentos y funcionamiento HTTP verificados. La auditoría de dependencias conserva hallazgos críticos y altos pendientes de triaje. |
| B. Demostración con datos sintéticos | **Preparada en el entorno aislado ensayado** | Usar cuentas y registros sintéticos, mantener loopback y acceso privado, preservar la base operativa y conservar evidencia sin datos personales. |
| C. Piloto institucional con datos reales | **Bloqueado** | R16 crítico. Requiere autorización institucional, evaluación jurídica y psicométrica, protocolo de información y acceso, gestión de incidentes y custodia. |
| D. Producción | **Bloqueada** | Resolver los bloqueos del piloto y acreditar infraestructura, HTTPS, modelo de permisos y sesión, atención de avisos de dependencias, recuperación, monitoreo, continuidad y accesibilidad. |

## Los 22 riesgos residuales de Fase 8.4

Traslado de las puntuaciones aprobadas como línea base documental. Los avisos de dependencias se registran como evidencia adicional en R14. Esa evidencia requiere triaje y una eventual reevaluación explícita del registro.

| ID | Riesgo residual | Puntuación | Nivel |
| --- | --- | ---: | --- |
| R01 | Exposición de datos psicológicos | 15 | Alto |
| R02 | Suplantación o intentos repetidos | 12 | Alto |
| R03 | Robo de JWT | 12 | Alto |
| R04 | Acceso administrativo indebido | 15 | Alto |
| R05 | Pérdida de datos | 10 | Alto |
| R06 | Pérdida de credenciales | 10 | Alto |
| R07 | Pérdida de la instancia Cloud | 15 | Alto |
| R08 | Retorno de la configuración publicada sin verificar | 8 | Medio |
| R09 | Fallo de migraciones | 10 | Alto |
| R10 | Manipulación de cuestionarios | 10 | Alto |
| R11 | Duplicación de resultados | 4 | Bajo |
| R12 | Errores de puntuación | 10 | Alto |
| R13 | Interpretación incorrecta de resultados | 15 | Alto |
| R14 | Dependencias vulnerables | 12 | Alto |
| R15 | Indisponibilidad | 12 | Alto |
| R16 | **Uso institucional de datos reales sin aprobación jurídica, institucional y psicométrica acreditada** | **20** | **Crítico** |
| R17 | Accesibilidad incompleta | 12 | Alto |
| R18 | Atomicidad del borrado y orden de preguntas heredadas | 6 | Medio |
| R19 | Concurrencia de reasignación y borrado de grupo | 12 | Alto |
| R20 | Transporte de producción insuficientemente protegido | 15 | Alto |
| R21 | Pérdida de custodia de exportaciones | 15 | Alto |
| R22 | Trazabilidad y respuesta operativa insuficientes | 12 | Alto |

Total: 1 crítico, 18 altos, 2 medios y 1 bajo. La [matriz de origen](MATRIZ_RIESGOS.md) incluye probabilidad, impacto, responsables y tratamientos.

## Prioridades para el cierre

1. **Bloqueo institucional.** Cotejar directamente los textos normativos primarios y obtener una decisión documentada sobre finalidad, base jurídica, avisos y derechos, conservación, incidentes, acceso a resultados y validación profesional de instrumentos.
2. **Seguridad técnica.** Resolver la exposición de las dependencias reportadas, decidir limitación de tasa y revocación, separar privilegios, y definir trazabilidad y exportaciones con minimización de datos.
3. **Condiciones operativas.** Validar TLS, recuperación, disponibilidad, custodia y accesibilidad en la infraestructura autorizada antes de admitir datos reales.
4. **Demostración sintética.** Mantener el procedimiento aislado y la evidencia reproducible. La Fase 8.3.6 y sus pendientes siguen aplazados por decisión del propietario.

Consulta la [auditoría](AUDITORIA_FINAL.md), la [trazabilidad](MATRIZ_TRAZABILIDAD.md) y las [pruebas de aceptación](PRUEBAS_ACEPTACION.md).
