# Preparación del despliegue gratuito para la demostración

> Para el candidato de Fase 11, aplicar el [procedimiento de acceso web directo](ACCESO_WEB_DIRECTO.md). El perfil con invitaciones descrito aquí corresponde al despliegue anterior.


Estado: propuesta en la rama local `despliegue-demo`, sobre `de4116898713df33197236bfd6978c83e67eb15b`. La demostración requiere autorización independiente. El alcance se limita a registros y cuentas sintéticos. La base persistente de Codex Cloud no es origen ni destino y la entrega no requiere dominios comprados, servicios de pago ni SSO.

## Compatibilidad y límites

Consulta técnica del **11 de diciembre de 2026, hora de Ecuador**.

| Plataforma | Propuesta y compatibilidad | Límites verificados o pendientes |
| --- | --- | --- |
| Vercel Hobby | Proyecto desde `frontend`, Vite, archivos estáticos y una función Node que controla la admisión y reenvía la API. Las rutas profundas llegan a la función después de resolver los archivos del build. | Hobby se destina a proyectos personales no comerciales según la fuente aportada. El acceso directo desde esta sesión devolvió 403 del proxy. Confirma la elegibilidad, Node 24, ejecución de funciones, configuración de 60 s y cuotas efectivas de tu cuenta antes de publicar. La propuesta no depende de Password Protection de pago. [Hobby](https://vercel.com/docs/plans/hobby) · [Vite](https://vercel.com/docs/frameworks/frontend/vite) · [Protección nativa](https://vercel.com/docs/deployment-protection) |
| Render Free | Un Web Service Node con raíz `backend`. Usa el bind `0.0.0.0` y el `PORT` provisto por Render. La admisión se aplica antes del login. Usa PostgreSQL externo por TLS. | La fuente aportada indica 750 horas gratuitas mensuales por workspace, suspensión tras 15 minutos sin actividad y reactivación de alrededor de un minuto. El proxy bloqueó la relectura directa. Confirma también CPU, RAM, cuota de transferencia y builds, salida a Neon por 5432 y chequeo de salud. Tratar el disco de aplicación como descartable. [Free](https://render.com/docs/free) · [Servicios web](https://render.com/docs/web-services) |
| Neon Free | Proyecto dedicado con PostgreSQL 17 y endpoint directo. TypeORM valida cadena y nombre del servidor. | Documentación oficial cotejada mediante GitHub. **100 CU-h/project/mes, 1 GB de PostgreSQL por proyecto hasta 20 GB por cuenta, 5 GB de egress por proyecto, 10 ramas por proyecto, escala a cero tras 5 minutos e historial de hasta 6 horas sujeto a su límite de cambios**. Confirmar versión y cuotas en la consola de la cuenta elegida. [Planes de Neon, revisión consultada](https://github.com/neondatabase/website/blob/a96a4867191de5731623dc5d7c3bd3438345620e/content/docs/introduction/plans.md) |

Node.js 24.22.3 y npm 11 se usaron localmente. Los planes pueden cambiar, y una cuota publicada no prueba la elegibilidad de una cuenta concreta. Si alguna condición exige pago, se detiene esa configuración. No se activan complementos, upgrades ni monitores de tráfico destinados a prevenir la suspensión. Preparar la demostración contando con el arranque en frío de Render y Neon. La función solicita 60 s y corta la espera del upstream a los 52 s. Ante un fallo de conexión o 502/503/504 devuelve 503 con Retry-After y requiere un reintento manual. No reenvía automáticamente escrituras.

## Arquitectura de acceso

El navegador carga el HTML y la API desde el mismo origen Vercel. La función exige una invitación individual de alta entropía con vencimiento UTC y emite una cookie firmada de hasta una hora con `Secure`, `HttpOnly`, `SameSite=Strict` y reenvía exclusivamente a un origen HTTPS de Render fijado en servidor. La función rechaza otros hosts y exige el origen canónico para métodos que modifican estado. El HTML se mueve fuera de `dist` durante el build para impedir acceso directo a `index.html`. Los archivos compilados genéricos y el favicon son públicos y carecen de datos y credenciales.

Render exige una llave de pasarela para todas las rutas de NestJS, incluido el login. La Function adjunta esa llave del lado servidor. El navegador continúa usando JWT y RBAC para los roles de la aplicación. La respuesta permite el CORS del único dominio aprobado. CORS no sustituye la verificación de la llave. Guarda un código distinto por alias, entrega por un canal privado y utiliza para cada rol solo las cuentas necesarias. El propietario conserva la cuenta administradora sintética. El tribunal usa el recorrido estudiantil o la vista administrativa mostrada por el propietario durante la sesión. Retirar un alias, acortar su vigencia o cambiar su hash invalida sus cookies cuando la versión nueva pasa a servir el origen canónico. Comprueba también que el origen canónico no siga asignado a versiones anteriores. La aplicación mantiene su comportamiento actual de JWT y carece de revocación individual de esos tokens. Para salir por completo, cerrar sesión en la aplicación y luego visitar `/salir-demo`.

La pasarela reduce exposición de la API, pero el dominio Render permanece alcanzable por red y responde con rechazo. La propuesta requiere verificar los bloqueantes de dependencias y el funcionamiento real de la puerta antes de compartir enlaces.

## Configuración de Vercel Hobby

Después de autorizar y publicar la rama de preparación en GitHub, importar el repositorio y seleccionar `despliegue-demo` y raíz `frontend`. Usar Node 24, la rama de producción de la demostración y un solo hostname canónico de Vercel. Configura los secretos solo en Production, habilita las variables de sistema para que VERCEL_ENV llegue a la función y mantén los despliegues automáticos deshabilitados cuando la cuenta lo permita. La configuración está en [vercel.json](../frontend/vercel.json) y la función en [gateway.js](../frontend/api/gateway.js).

| Variable | Valor requerido |
| --- | --- |
| `VITE_API_URL` | `/api/demo`. El build de Vercel lo fija explícitamente. Es el único valor de esta tabla destinado al navegador. |
| `DEMO_VERCEL_ORIGIN` | Origen HTTPS canónico del frontend, sin barra final ni ruta. |
| `DEMO_RENDER_ORIGIN` | Origen HTTPS canónico del servicio Render, sin barra final ni prefijo API. |
| `DEMO_GATEWAY_KEY` | 32 bytes aleatorios en hexadecimal en configuración privada, idénticos en Vercel y Render. |
| `DEMO_SESSION_SECRET` | 32 bytes aleatorios en hexadecimal, independientes de la llave de pasarela y del JWT. Solo en Vercel. |
| `DEMO_VIEWERS_JSON` | Objeto JSON privado con hasta 20 alias sintéticos. Cada alias apunta a un objeto con las claves sha256 y expiresAt. El valor expiresAt usa UTC, en formato AAAA-MM-DDTHH:mm:ssZ, sin fracciones. |

Usar generador seguro o gestor de contraseñas para generar cada código, con formato de 64 dígitos hexadecimales minúsculos. El hash se obtiene con `printf '%s' "$codigo" | openssl dgst -sha256` después de capturar el código sin eco en una terminal privada. Mantener el valor original fuera de Git, de publicaciones y de variables `VITE_*`. El formulario de admisión recibe el código por POST y la función conserva solo su huella en la configuración.

## Configuración de Render Free

Crear el Web Service con el plan **Free**, raíz `backend`, sin activación automática desde Git durante la preparación. El [Blueprint propuesto](../render.yaml) registra los comandos y variables. Antes de aplicarlo, confirmar configuración equivalente en la consola y el chequeo TCP sin ruta HTTP pública. El backend abre el puerto tras el prechequeo oficial de esquema. Usar TLS público en el dominio asignado de Render y mantener la llave de pasarela en secretos.

- **Build:** `npm ci --include=dev && npm run build`.
- **Start:** `test "$DEMO_MODE" = 1 && npm run start:prod`. `npm run start:prod` ejecuta la salida de NestJS.
- Configurar `NODE_VERSION=24.22.3`, `HOST=0.0.0.0`, `DEMO_MODE=1`, `CORS_ORIGIN=<origen Vercel exacto>`, `DB_SSL_MODE=verify-full`, `DB_PORT=5432`, `JWT_EXPIRES_IN=1h`. El puerto web es el `PORT` que proporciona Render. `DB_PORT` corresponde solo a PostgreSQL.
- Configurar `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET` aleatorio de al menos 32 bytes y `DEMO_GATEWAY_KEY`. Las variables `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` deben quedar ausentes en Render. `DB_SSL_CA` solo es para una CA privada en PEM; los certificados públicos de Neon se validan con las raíces de confianza de Node.

## Neon Free, esquema y primer administrador

1. En la autorización futura, crear un proyecto **nuevo** Free dedicado a la demostración, seleccionar PostgreSQL 17 y crear `tesis_demo` con el esquema activo `public`. Elegir el hostname directo de Neon, sin `-pooler`, y suministrar los campos separados de la conexión. El cliente Node activa TLS, verifica cadena y comprueba el hostname esperado. Evita conectar por IP o usar banderas que desactiven validación. [TLS oficial de Neon](https://github.com/neondatabase/website/blob/a96a4867191de5731623dc5d7c3bd3438345620e/content/docs/connect/connect-securely.md)
2. En una terminal privada y con destino verificado, usar las credenciales autorizadas para DDL. El migrador toma un bloqueo asesor de transacción, consulta catálogos, usa `public` y exige las estructuras y el historial exactos. No solicita instalar extensiones. En PostgreSQL desechable 17.12 se verificaron el estado vacío, la aplicación atómica de las cuatro migraciones y la reejecución sin pendientes por TLS. Queda por verificar sobre el Neon real el catálogo, el rol con permisos para las migraciones y el prechequeo con la cuenta de ejecución. Neon documenta el rol gestionado neon_superuser y la ausencia de superusuario PostgreSQL convencional. [Compatibilidad de Neon](https://github.com/neondatabase/website/blob/a96a4867191de5731623dc5d7c3bd3438345620e/content/docs/reference/compatibility.md) No activar `synchronize` ni `migrationsRun`.

   ```bash
   # Ejecutar únicamente tras autorización y contra tesis_demo.
   cd backend
   npm ci --include=dev
   npm run build
   node dist/database/migrate.js --check
   node dist/database/migrate.js
   node dist/database/migrate.js --check
   ```

3. Con las credenciales anteriores inyectadas en esa terminal, usar el [aprovisionador sintético](../backend/scripts/provision-demo.cjs). Requiere hostname directo bajo `.neon.tech`, `DB_NAME=tesis_demo`, TLS verificado, esquema listo y ausencia de usuarios, asignaciones, intentos y resultados. Reutiliza el aprovisionamiento inicial existente y agrega el estudiante y sus asignaciones ficticias. Ejecutarlo una vez, antes de habilitar Render. Si falla después de crear el administrador, inspeccionar el destino sintético antes de repetir. No se insertan resultados. Los resultados se generan en la demostración por los flujos normales.

   ```bash
   (
     set +x
     read -r -p 'Correo administrativo sintético: ' INITIAL_ADMIN_EMAIL
     read -r -s -p 'Clave administrativa: ' INITIAL_ADMIN_PASSWORD; printf '\n'
     read -r -p 'Correo estudiantil sintético: ' DEMO_STUDENT_EMAIL
     read -r -s -p 'Clave estudiantil: ' DEMO_STUDENT_PASSWORD; printf '\n'
     export INITIAL_ADMIN_EMAIL INITIAL_ADMIN_PASSWORD DEMO_STUDENT_EMAIL DEMO_STUDENT_PASSWORD
     CONFIRM_SYNTHETIC_DB=tesis_demo node scripts/provision-demo.cjs
   )
   ```

   Las cuentas deben usar alias `@example.test` y contraseñas independientes de 24 a 72 bytes. Generarlas en el gestor privado. Cerrar la terminal temporal al finalizar. Validar un rol de ejecución con permisos mínimos sobre tablas y secuencias, separado del rol de DDL si la consola y el prechequeo lo permiten. La reducción de privilegios requiere probar prechequeo, arranque y recorrido con ese rol. El pool de la aplicación en modo demostración admite hasta tres conexiones.

## Dependencias y puerta de publicación

La [revisión de Fase 9.2](SEGURIDAD_DEMO_PUBLICACION.md) contiene los dos avisos críticos corregidos, el nuevo resultado de npm y las prioridades sobre avisos altos. Antes de compartir enlaces, verificar el perfil real en Vercel, Render y Neon y resolver o aceptar expresamente el riesgo de los avisos altos aplicables. Evitar `npm audit fix --force`.

### Aceptación técnica posterior a la autorización

- Confirmar que el build deja activos y favicon en `dist` y el HTML protegido solo en el paquete de la función. Verificar que `/`, una ruta profunda y `/index.html` piden invitación sin cookie y que una vista previa no puede convertirse en otro origen autorizado.
- Confirmar que la llamada directa a Render, incluido `POST /api/auth/login`, devuelve `403` sin llave y que pasar por la puerta sin JWT devuelve `401` en una ruta protegida. Verificar login, roles, expiración, cierre de sesión y revocación del alias. Confirmar CORS para el origen exacto y rechazo para uno ajeno.
- Confirmar con ambas cuentas sintéticas el [recorrido académico](GUIA_DEMOSTRACION.md), incluida recarga de rutas React Router, consulta, entrega idempotente y exportación. Medir el primer acceso después de inactividad sin mantener activos los servicios artificialmente.
- Confirmar en Neon el nodo PostgreSQL 17, estado listo, cuatro migraciones exactas, ambas cuentas sintéticas, 126 preguntas semilla y ausencia inicial de resultados. Registrar evidencia agregada y conservar secretos fuera de capturas, logs y Git.

## Traslado posterior a ULEAM

La entrega a ULEAM parte de código y lockfiles aprobados, documentación y **una base institucional nueva**. Seleccionar el entorno, red y controles institucionales, preparar TLS y mínimos privilegios, sustituir la puerta temporal por el acceso institucional aprobado y ejecutar las migraciones con un rol autorizado. La base de Codex Cloud sigue excluida.

Si ULEAM solicita conservar evidencia de la demostración, autorizar por separado un respaldo `pg_dump -Fc` de **Neon sintético**, verificar huella, cifrarlo y restaurarlo primero en una copia aislada. Comparar conteos, versionado, secuencias e historial. La instancia institucional debe emitir credenciales y JWT nuevos. Retirar alias y cuentas sintéticas del perfil final, invalidar secretos temporales y apagar o eliminar los recursos gratuitos solo con autorización. El uso de datos reales exige las aprobaciones y controles del [plan institucional](PLAN_PENDIENTES_INSTITUCIONALES.md). Consulta [respaldo y recuperación](RESPALDO_Y_RECUPERACION.md) y el [dictamen](DICTAMEN_PREPARACION.md).


## Validación local de esta preparación

- **114 unitarias, 57 de integración y 13 de HOST**, aprobadas. Compilación de ambos componentes, TypeScript y ESLint aprobados. El frontend compiló la variante de Vercel y se comprobó que el artefacto HTML salió del directorio público.
- **Ocho pruebas de la función**: rechazo anónimo, cookie y salida, host y origen ajenos, caducidad y firma, encaminamiento limitado, soporte de límites y fallo controlado sin repetir escrituras. Las rutas de Vercel se validaron también con `@vercel/routing-utils` 6.6.2, instalado en un directorio temporal fuera del repositorio.
- **Integración TLS y puerta NestJS**: conexión cifrada contra PostgreSQL 17.12 descartable, rechazo de certificado no confiable y nombre incorrecto, migrador repetible, CORS exacto y rechazo del acceso directo, incluso al login. La verificación de un destino ajeno del aprovisionador se realizó sin abrir una conexión.
- Blueprint analizado localmente como YAML. Quedan pendientes el empaquetado real de la función, la validación del Blueprint en Render, la emisión de TLS pública, las pruebas de provisión en Neon y la comprobación de plan en las consolas. Estas verificaciones requieren una autorización posterior y no se simulan como verificadas por el proveedor.

Comandos adicionales locales, después de instalar dependencias y compilar el backend:

```bash
node --test frontend/test/gateway.test.js
bash backend/test/demo/run.sh
```

## Candidato de Fase 10

Para una actualización posterior desde el esquema de cuatro migraciones, seguir el [procedimiento coordinado de Fase 10](ACTUALIZACION_DEMO_FASE_10.md). La [auditoría 9.6](AUDITORIA_DEPENDENCIAS_FASE_96.md) sustituye la medición histórica de dependencias para este candidato.
