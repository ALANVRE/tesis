# Sistema de Evaluaciones ULEAM

Proyecto de tesis para administrar evaluaciones de orientación vocacional CHASIDE y de salud general GHQ-28. Permite asignar cuestionarios, presentar ítems, persistir intentos y consultar puntuaciones con trazabilidad. El cálculo implementado requiere validación psicométrica e institucional antes de usarse con fines oficiales o clínicos.

## Funcionalidades

- Inicio de sesión y acceso según rol. El administrador gestiona grupos, asignaciones, cuestionarios, borradores y publicaciones, y consulta resultados. El estudiante responde evaluaciones activas asignadas directamente o por su grupo.
- Catálogos de intentos y publicaciones inmutables, entrega idempotente y preservación de resultados históricos.
- Paginación del directorio, asignaciones y resultados; archivo XML de la página visible y detalle imprimible desde el navegador.

## Arquitectura y requisitos

Cliente React/TypeScript/Vite con API REST NestJS/TypeScript, TypeORM y PostgreSQL. JWT autentica peticiones y los guards aplican roles. El entorno de referencia usa Node.js 24.22.3, npm 11.19.1 y PostgreSQL 17.12. Docker aprovisiona PostgreSQL desechable para la integración.

Desde la raíz, instala y compila ambos componentes:

```bash
npm --prefix backend ci
npm --prefix frontend ci
npm --prefix backend run build
npm --prefix frontend run build
```

Sigue el [manual de instalación](docs/INSTALACION.md) para una base nueva, una existente o una restauración. El backend exige un esquema compatible y cero migraciones pendientes, verificados con `node dist/database/migrate.js --check`. La [propuesta de configuración Cloud](docs/CONFIGURACION_CODEX_CLOUD.md) contiene el arranque privado coordinado y permanece pendiente de publicación.

Desde `backend`, ejecuta `npm test -- --runInBand`, `npm run test:e2e -- --runInBand` y `npm run test:e2e:host`. La línea base del candidato tiene 184 pruebas aprobadas y el entorno privado conserva cuatro migraciones aplicadas, con cero pendientes.

## Documentación técnica

| Documento | Alcance |
| --- | --- |
| [Arquitectura](docs/ARQUITECTURA.md) | Capas y ocho diagramas de componentes y secuencias. |
| [Base de datos](docs/BASE_DE_DATOS.md) | Tablas, claves, índices, disparadores y migraciones. |
| [API](docs/API.md) | Rutas, roles, DTO, códigos HTTP y ejemplos sintéticos. |
| [Reglas de negocio](docs/REGLAS_DE_NEGOCIO.md) | Asignaciones, intentos, idempotencia, publicaciones y puntuación. |
| [Manual técnico](docs/MANUAL_TECNICO.md) | Instalación, entorno, arranque, pruebas, cobertura y diagnóstico. |
| [Limitaciones y pendientes](docs/LIMITACIONES_Y_PENDIENTES.md) | Riesgos técnicos, requisitos institucionales y condiciones para producción. |

## Instalación y operación

| Documento | Alcance |
| --- | --- |
| [Instalación](docs/INSTALACION.md) | Instalación nueva, base existente, recuperación y pruebas. |
| [Configuración de Codex Cloud](docs/CONFIGURACION_CODEX_CLOUD.md) | Inventario observado, setup propuesto y arranque privado reproducible. |
| [Despliegue](docs/DESPLIEGUE.md) | Infraestructura candidata, operación y dimensionamiento preliminar. |
| [Checklist de producción](docs/CHECKLIST_PRODUCCION.md) | Requisitos, bloqueantes y revisión con lector de pantalla. |

## Seguridad, privacidad y continuidad

- [Seguridad y privacidad](docs/SEGURIDAD_Y_PRIVACIDAD.md)
- [Respaldo y recuperación](docs/RESPALDO_Y_RECUPERACION.md)
- [Mantenimiento](docs/MANTENIMIENTO.md)
- [Gestión de incidentes](docs/GESTION_INCIDENTES.md)
- [Matriz de riesgos](docs/MATRIZ_RIESGOS.md)

## Manuales de usuario

- [Manual del administrador](docs/MANUAL_ADMINISTRADOR.md)
- [Manual del estudiante](docs/MANUAL_ESTUDIANTE.md)

## Cierre técnico y entrega académica

- [Resumen ejecutivo final](docs/RESUMEN_EJECUTIVO_FINAL.md)
- [Acta de cierre técnico](docs/ACTA_CIERRE_TECNICO.md)
- [Guía de demostración sintética](docs/GUIA_DEMOSTRACION.md)
- [Inventario de entregables](docs/INVENTARIO_ENTREGABLES.md)
- [Plan de pendientes institucionales](docs/PLAN_PENDIENTES_INSTITUCIONALES.md)
- [Auditoría final](docs/AUDITORIA_FINAL.md), [matriz de trazabilidad](docs/MATRIZ_TRAZABILIDAD.md), [pruebas de aceptación](docs/PRUEBAS_ACEPTACION.md) y [dictamen](docs/DICTAMEN_PREPARACION.md).

## Bitácoras conservadas

| Documento | Lectura |
| --- | --- |
| [Seguridad](backend/SEGURIDAD.md) | Matriz de acceso de fases anteriores, configuración y SSO. La API vigente incluye además las rutas de edición y Dashboard. |
| [Motor de evaluaciones](backend/MOTOR_EVALUACIONES.md) | Auditoría de catálogos y pruebas de fórmulas. La escala fija CHASIDE y la etiqueta GHQ-28 descritas allí son históricas. |
| [Integridad de resultados](backend/INTEGRIDAD_RESULTADOS.md) | Incorporación del intento persistente y sus dos primeras migraciones. |
| [Migraciones](backend/BASE_DATOS_MIGRACIONES.md) | Diagnóstico del esquema legado y procedimiento de recuperación. El modelo actual tiene cuatro migraciones. |
| [Administración de cuestionarios](backend/ADMINISTRACION_CUESTIONARIOS.md) | Diseño de borradores, publicación y permisos. El resumen por estudiante consulta el ID solicitado bajo autorización administrativa. |
| [Rendimiento](backend/RENDIMIENTO.md) | Comparativa sintética y cambios de consultas e índices de Fase 6. Sus métricas reflejan esa fase y su instrumentación. |
| [Calidad del código](backend/CALIDAD_CODIGO.md) | Correcciones de tipado, cobertura y prueba de borrado transaccional de grupos. |
| [Guía de interfaz](frontend/GUIA_INTERFAZ.md) | Flujos visuales, navegación, exportaciones y alcance de las pruebas de accesibilidad. |
| [Plantilla backend](backend/README.md) y [plantilla frontend](frontend/README.md) | Documentos de arranque de los frameworks. La configuración específica se encuentra en el manual de este repositorio. |

## Estado y límites

Referencia técnica del candidato `dab2d59a3755d7f4e86e15e4223ea153a2a671c5`, activo en desarrollo privado. El propietario aplazó Fase 8.3.6. Quedan pendientes el ensayo funcional de los envoltorios, la verificación del retorno íntegro y la publicación de la configuración Cloud. Las siguientes fases documentales pueden continuar. SSO permanece deshabilitado. La reanudación, el acceso de estudiantes a sus puntuaciones, la validación psicométrica, la auditoría de accesibilidad y la preparación de producción están pendientes.

### Fase 10 en revisión

El [constructor y flujo de evaluaciones](docs/FASE_10_CUESTIONARIOS.md) documenta el candidato aislado, la quinta migración y la activación coordinada. Consulta los recorridos de [administración](docs/MANUAL_ADMINISTRADOR.md#cuestionarios-personalizados-y-seguimiento) y [estudiantes](docs/MANUAL_ESTUDIANTE.md#guardado-y-reanudación-en-fase-10).
