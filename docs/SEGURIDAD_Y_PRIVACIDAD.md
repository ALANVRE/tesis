# Seguridad y privacidad

Revisión del código de ALANVRE/tesis en `dab2d59a3755d7f4e86e15e4223ea153a2a671c5`. Los controles aquí descritos corresponden al desarrollo privado. La ULEAM debe determinar la habilitación del tratamiento de datos reales y las condiciones de un piloto o producción.

## Controles implementados

```mermaid
flowchart LR
    UI["React: sesión local a la pestaña"] --> API["NestJS: validación de entrada"]
    API --> JWT["Guard JWT global: firma y vigencia"]
    JWT --> RBAC["Guard de roles y controles de pertenencia"]
    RBAC --> SVC["Servicios: transacciones y versiones"]
    SVC --> PG["PostgreSQL: claves, restricciones y disparadores"]
    RBAC --> EXP["Resultados administrativos: exportación en el navegador"]
```

| Control | Implementación |
| --- | --- |
| Autenticación | Login con correo y contraseña, token Bearer HS256. Passport verifica firma, algoritmo, emisor, audiencia y expiración. La estrategia exige identificador entero positivo y expiración entera, vuelve a consultar la cuenta y admite solo los roles implementados. La vigencia configurable es de 60 segundos a 24 horas, una hora por defecto. |
| Contraseñas | El aprovisionamiento inicial aplica bcrypt con coste 12. El login usa bcrypt.compare, rechaza credenciales retiradas y contraseñas que exceden el límite de bcrypt de 72 bytes. Login inválido devuelve un mensaje genérico. |
| Alta inicial | La configuración exige correo y contraseña conjunta, valida formato y longitud, y rechaza contraseñas retiradas. El servicio conserva un administrador existente. El arranque normal mantiene vacías las variables de alta inicial. Aprovisiona solo mediante terminal privada y con autorización independiente. |
| Sesión | El cliente guarda el token en sessionStorage. El cierre y la respuesta 401 limpian el estado local. La API vuelve a leer el rol de la cuenta por petición. El diseño carece de revocación individual de JWT, bloqueo por dispositivo o renovación mediante refresh token. |
| Autorización y pertenencia | JWT es global salvo rutas marcadas públicas y RBAC se aplica en el servidor. La UI refleja el rol. La asignación, el propietario del intento y el cuestionario activo se validan en el servicio. El identificador de estudiante en un envío se deriva de la sesión. |
| Validación | ValidationPipe transforma DTO, aplica lista permitida y rechaza campos desconocidos. Las rutas usan validadores de ID, límites de paginación y comprobaciones de pertenencia y estado. Los errores 500 presentan un mensaje genérico. |
| Red y caché | CORS aplica una lista de orígenes y expone los encabezados de versión. Los orígenes locales autorizados en el perfil operativo son 127.0.0.1:5173 y localhost:5173 por HTTP. CORS limita el acceso desde navegadores. Los guards siguen comprobando cada solicitud protegida. Cache-Control: no-store se añade a las respuestas de la API que pasan por ese middleware. |
| HOST y TLS | HOST explícito se valida como IP. El perfil privado fija 127.0.0.1 en NestJS y Vite y mantiene PostgreSQL en loopback. Omitir HOST conserva el bind heredado. Direcciones comodín válidas pueden escuchar en interfaces adicionales. Producción requiere HTTPS, proxy autorizado, política de orígenes exacta y revisión de la red y los certificados. |
| PostgreSQL | Acceso privado con credenciales configuradas fuera del repositorio. TypeORM usa synchronize=false y migrationsRun=false. El arranque descarta esquemas incompatibles o migraciones pendientes. La separación de roles de base para ejecución, migración y respaldo debe verificarse en producción. |
| Resultados y publicaciones | El inicio fija catálogo y versión. La entrega comprueba propietario y respuestas, bloquea el intento dentro de la transacción y asocia un único resultado. El mismo envío puede reutilizar el resultado anterior, con 409 cuando cambia el contenido de un intento completado. Los disparadores impiden actualizar, eliminar o truncar catálogos históricos y revisiones publicadas desde las operaciones ordinarias. |
| Exportaciones | Resultados es una ruta administrativa. La UI genera XML de la página visible con escape de caracteres y celdas tipadas como texto. El PDF depende de la impresión del navegador. Cache-Control y RBAC siguen aplicando a la API. La custodia de las copias descargadas o impresas requiere controles del puesto y política institucional. |

Evidencia de implementación en [arranque HTTP](../backend/src/main.ts), [estrategia JWT](../backend/src/auth/strategies/jwt.strategy.ts), [configuración de autenticación](../backend/src/auth/auth.config.ts), [servicio de autenticación](../backend/src/auth/auth.service.ts), [intentos](../backend/src/resultados/evaluation-attempts.service.ts), [sesión cliente](../frontend/src/services/session.ts) y [exportaciones](../frontend/src/pages/Resultados.tsx).

## Matriz de acceso efectivo

| Dato o capacidad | Sin sesión | Estudiante autenticado | Administrador autenticado |
| --- | --- | --- | --- |
| Sesión y perfil | Página de login del frontend y POST /api/auth/login. POST /api/auth/sso es público y devuelve 503. | Consulta su propio perfil. | Consulta su propio perfil. |
| Directorio, grupos y asignaciones | API protegida. | Su disponibilidad se deriva de las asignaciones directas y de grupo. Sin acceso al directorio administrativo. | Consulta directorio y grupos y gestiona vínculos y asignaciones por las rutas habilitadas. |
| Cuestionarios y preguntas | API protegida. | Consulta cuestionarios activos asignados y las preguntas autorizadas para responder. | Consulta y administra catálogo, borradores y publicaciones con las restricciones vigentes. |
| Intentos | API protegida. | Crea y consulta sus intentos y envía respuestas dentro de los controles de propiedad. | Consulta administrativa de resultados. Las rutas de inicio, consulta de intento por UUID y envío requieren rol estudiante. |
| Resultados y respuestas | API protegida. | Recibe confirmación de entrega. La interfaz y la API vigente carecen de un listado personal de puntuaciones. | Consulta resultados paginados y genera exportaciones en el navegador. La proyección administrativa excluye las respuestas individuales crudas. |
| Hashes, tokens y credenciales de infraestructura | Sin acceso. | El login emite su propio token, que es un secreto personal de sesión. | El login emite su propio token. El rol no concede acceso API a hashes, credenciales de infraestructura ni tokens ajenos. |

Los operadores de infraestructura con acceso a PostgreSQL, archivos de estado o respaldos tienen un ámbito distinto del RBAC de aplicación. La ULEAM debe aprobar la segregación, las revisiones de privilegios y la trazabilidad. Consulta el [inventario de API](API.md) y el [modelo de datos](BASE_DE_DATOS.md).

## Tratamiento de datos personales

| Datos | Finalidad técnica | Minimización y custodia recomendadas |
| --- | --- | --- |
| Identificadores, nombres, correos y rol | Autenticar, ofrecer el perfil y administrar asignaciones. | Usar identificadores internos y el correo necesario. Separar el directorio de exportaciones y excluirlo de capturas, pruebas y logs. |
| Información académica, grupos y asignaciones | Autorizar el cuestionario según afiliación y organizar su aplicación. | Limitar atributos a los necesarios. Validar origen y vigencia del vínculo y revisar periódicamente los accesos. |
| Respuestas e intentos | Puntuar y acreditar la entrega y versión del instrumento. | Acceso restringido por defecto. Evaluar si conservar respuestas individuales es necesario y por cuánto tiempo. Separar los identificadores cuando sea viable. |
| Resultado CHASIDE | Informar perfiles vocacionales conforme al algoritmo implementado. | Uso orientativo con contexto profesional y revisión institucional. No fija una carrera ni justifica decisiones automatizadas sobre admisión. |
| Datos GHQ-28 | El sistema calcula puntuaciones de un cuestionario de salud general. | Tratar como información de sensibilidad elevada por su relación con la salud psicológica. La puntuación no constituye diagnóstico clínico. Limitar el acceso a funciones expresamente autorizadas. |
| Exportaciones, registros y respaldos | Operación, investigación de incidentes y recuperación. | Controlar destinatarios, plazos, cifrado y soporte físico. Aplicar la política de privacidad también a copias, archivos impresos y evidencias. |

Proponer un inventario por finalidad y destinatario, un aviso accesible antes de la recogida, mecanismos de ejercicio de derechos, revisión de permisos, plazo por categoría, eliminación verificable y registro de decisiones. Para responsabilidad demostrada, conservar evidencias mínimas de autorizaciones, controles, incidentes y pruebas sin adjuntar datos sensibles a la documentación técnica.

## Brechas y decisiones pendientes

| Evidencia técnica | Impacto y prioridad | Tratamiento propuesto |
| --- | --- | --- |
| La configuración global y login carecen de un limitador explícito en el código inspeccionado. | Intentos repetidos sobre cuentas. Alta. | Diseñar límites por cuenta y origen en API o proxy, alertas, y recuperación que evite bloqueos abusivos. Verificar controles externos en el despliegue. |
| sessionStorage es legible por JavaScript del origen y el cierre es local. | Un token sustraído puede seguir vigente. Alta. | Evaluar expiración ajustada, revocación individual, protección frente a XSS y política CSP bajo diseño autorizado. |
| El directorio proyecta columnas y el perfil serializa campos explícitos. La entidad User carece de exclusión por defecto del hash. | Una futura respuesta genérica de la entidad podría incluir el hash. Alta. | Establecer exclusión por defecto y selección explícita solo en login, con regresión de serialización. |
| El rol admin concentra administración, resultados y exportaciones. La exportación se genera en el cliente. | Riesgo de acceso excesivo, redistribución y baja trazabilidad. Alta. | Definir perfiles profesionales y permisos separados, controles de destino y auditoría proporcional de consultas y exportaciones. |
| Los guards y el prechequeo protegen la API. La configuración de desarrollo carece de terminación HTTPS propia y la provisión institucional de red, auditoría y custodia queda pendiente. | Exposición de transporte o persistencia si se replica el entorno privado en producción. Alta. | Implantar TLS y control de red, secretos gestionados, auditoría mínima, privilegio mínimo y retención aprobada. |
| El borrado de preguntas heredadas y el reordenamiento son operaciones separadas. El borrado del grupo es transaccional y la reasignación es un flujo separado sin FK física en users.grupoId. | Orden inconsistente o referencia académica obsoleta. Media y alta, respectivamente. | Preparar ensayos de concurrencia y caracterización antes de un cambio autorizado. |

La ULEAM debe validar la base jurídica por finalidad y categoría de datos, el alcance con posibles menores de edad, consentimiento cuando aplique, condición de responsable y encargados, acceso profesional, transferencias, plazos de conservación, atención de derechos, análisis de impacto cuando proceda, canal de incidentes y necesidad de delegado de protección de datos. Debe validar psicométricamente los instrumentos y decidir usos permitidos, acceso del estudiante a puntuaciones y políticas de reanudación y conservación. Esta revisión técnica no establece cumplimiento normativo integral.

## Referencias oficiales y estado de consulta

Intentos de consulta desde Codex Cloud el **7 de diciembre de 2026, hora de Ecuador**. El proxy devolvió HTTP 403 y no entregó el contenido. Las siguientes referencias identifican los documentos que deben cotejarse con su texto oficial vigente. Por esa limitación se omiten artículos, números de resoluciones y plazos específicos que no pudieron verificarse.

- Ecuador. Ley Orgánica de Protección de Datos Personales, Quinto Suplemento del Registro Oficial 459, 26 de mayo de 2021. [Registro Oficial](https://www.registroficial.gob.ec/) · [PDF de la Asamblea Nacional](https://www.asambleanacional.gob.ec/es/system/files/ley_organica_de_proteccion_de_datos_personales.pdf)
- Ecuador. Reglamento General a la Ley Orgánica de Protección de Datos Personales, Decreto Ejecutivo 904, Segundo Suplemento del Registro Oficial 435, 13 de noviembre de 2023. [Registro Oficial](https://www.registroficial.gob.ec/) · [PDF del Reglamento en Gob.ec](https://www.gob.ec/sites/default/files/regulations/2023-11/Reglamento%20General%20a%20la%20Ley%20Org%C3%A1nica%20de%20Protecci%C3%B3n%20de%20Datos%20Personales.pdf)
- Superintendencia de Protección de Datos Personales. Consultar el catálogo vigente y sus disposiciones sobre gestión de riesgos y evaluación de impacto, incidentes, transferencias y obligaciones del responsable o encargado. [Normativa de la SPDP](https://spdp.gob.ec/normativa/)

Las limitaciones de consulta y la revisión jurídica pendiente se trasladan a la [gestión de incidentes](GESTION_INCIDENTES.md) y al [checklist de producción](CHECKLIST_PRODUCCION.md).

## Demostración y Fase 10

El flujo distingue expiración de JWT y de invitación. En ambos casos se elimina la sesión de la aplicación y se navega al inicio. La página se oculta antes de entrar a la caché de navegación y se recarga si el navegador la recupera desde ese estado. Las respuestas confirmadas siguen protegidas por JWT, propiedad y asignación vigente. Consultar la [auditoría de dependencias](AUDITORIA_DEPENDENCIAS_FASE_96.md) y las [condiciones de retorno](ACTUALIZACION_DEMO_FASE_10.md).
