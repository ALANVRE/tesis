# Actualización y retorno de la demostración privada

> Para el candidato de Fase 11, aplicar el [procedimiento de acceso web directo](ACCESO_WEB_DIRECTO.md). El perfil con invitaciones descrito aquí corresponde al despliegue anterior.


Este procedimiento requiere autorización posterior. Mantiene los planes gratuitos, la autenticación de la demostración y el uso de datos sintéticos. La [configuración de las plataformas](DESPLIEGUE_DEMO_GRATUITO.md) sigue siendo la referencia para las variables existentes. El operador debe sustituir `SHA_AUTORIZADO` por el SHA completo que se apruebe después de publicar el código.

## Preparación común

1. En Render, desactivar **Auto-Deploy** y comprobar qué SHA está atendiendo. En Vercel, comprobar la **Production Branch** y desactivar la publicación automática del candidato a Production. Si el plan o la integración impiden controlar la promoción, no empujar a la rama de producción durante la preparación. Preparar una versión privada de mantenimiento que devuelva HTTP 503 tanto para documentos como para API y para sesiones existentes. Verificar que se puede promover y retirar manualmente en el plan activo.
2. En un checkout de preparación, ejecutar `git fetch origin`, `git switch --detach SHA_AUTORIZADO` y comprobar `git status --porcelain` y `git rev-parse HEAD`. Registrar el SHA de las compilaciones y preservar el artefacto de compatibilidad con ambas banderas en cero.
3. Promover el aviso de mantenimiento, suspender el servicio web que escribe en Neon y detener las tareas autorizadas que abran conexiones de escritura. Comprobar desde un navegador con y sin sesión que las rutas públicas de la demostración quedan bloqueadas. Identificar y drenar las transacciones sobre la base antes del inventario.

## 1. Neon

Obtener el hostname directo desde el panel **Connect**, desactivar el pooler y seleccionar la base `tesis_demo`. Mantener `DB_SSL_MODE=verify-full` en el migrador y `PGSSLMODE=verify-full` en las herramientas de PostgreSQL. Configurar hostname, puerto 5432, usuario y base sin imprimirlos y utilizar un gestor privado para las contraseñas. Confirmar `current_database()`, `current_schema()`, `server_version_num` y el rol esperado. El cliente debe verificar el certificado y el hostname aunque el servidor detrás de un proxy informe otro estado en `pg_stat_ssl`.

En una estación autorizada con Bash, cliente PostgreSQL 17 y GnuPG, establecer el destino privado y la configuración de conexión `PGHOST`, `PGPORT`, `PGDATABASE` y `PGUSER` desde el panel. Autenticar sin pasar credenciales en argumentos o historial. Los siguientes comandos usan `~/.pgpass` con permisos 600 o el mecanismo privado equivalente. GPG solicita la frase en la estación.

```bash
set -euo pipefail
umask 077
export PGSSLMODE=verify-full
test "${PGDATABASE:?}" = tesis_demo
psql -X -v ON_ERROR_STOP=1 -Atc "SELECT current_database(), current_schema(), current_setting('server_version_num'), current_user"
backup_dir="$HOME/respaldos-tesis"
mkdir -p -m 700 "$backup_dir"
backup=$(mktemp "$backup_dir/tesis_demo-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX.dump.gpg")
pg_dump --no-owner --no-acl -Fc | gpg --symmetric --cipher-algo AES256 --output - > "$backup"
sha256sum "$backup" > "$backup.sha256"
sha256sum -c "$backup.sha256"
gpg --decrypt "$backup" >/dev/null
```

Si una etapa falla, marcar el artefacto como incompleto. Conservar una copia cifrada externa y cotejar su SHA-256. Restaurar una copia de ese mismo archivo en un PostgreSQL 17 desechable de identidad independiente mediante `gpg --decrypt ... | pg_restore --exit-on-error --single-transaction --no-owner --no-acl --dbname=tesis_ensayo`. Comparar inventario por tabla, filas ordenadas por clave, catálogos, intentos, resultados y secuencias. Ensayar la quinta migración sobre la copia y comprobar cero pendientes, reejecución sin cambios y prechequeo del retorno. No reutilizar las variables del origen en la restauración.

Sobre el destino confirmado y en la ventana autorizada, usar el entorno privado del migrador en el checkout candidato.

```bash
cd backend
npm ci --include=dev
npm run build
test "$DB_NAME" = tesis_demo
test "$DB_SSL_MODE" = verify-full
node dist/database/migrate.js --check
# Continuar solo tras confirmar una única migración pendiente, QuestionnaireWorkflow1760000004000.
node dist/database/migrate.js
node dist/database/migrate.js --check
node dist/database/migrate.js
```

Comprobar cinco entradas de migración, cero pendientes, relaciones válidas, registros anteriores conservados y columnas originales con la misma huella. No habilitar `synchronize`, `migrationsRun` ni el aprovisionador.

## 2. Render

1. Seleccionar manualmente la revisión aprobada. Usar **Root Directory** `backend`, Node `24.22.3` y **Build Command** `npm ci --include=dev && npm run build`.
2. Establecer `EVALUATION_WORKFLOW=0` para el primer arranque compatible. Mantener `DEMO_MODE=1`, `DEMO_GATEWAY_KEY`, `CORS_ORIGIN` exacto, `DB_SSL_MODE=verify-full`, `HOST=0.0.0.0` y el `PORT` inyectado por Render. Mantener el resto de variables del [perfil vigente](DESPLIEGUE_DEMO_GRATUITO.md) y dejar ausente el aprovisionamiento inicial.
3. Usar `test "$DEMO_MODE" = 1 && report=$(node dist/database/migrate.js --check) && printf '%s\n' "$report" && test "$report" = 'Esquema compatible. Sin migraciones pendientes.' && npm run start:prod`. Revisar el prechequeo y arranque y confirmar que el dominio directo sin llave devuelve 403. El código comprueba el contrato al abrir la conexión. Una migración pendiente debe impedir el arranque.

## 3. Vercel y reapertura

1. Mantener **Root Directory** `frontend`, Node 24.x y `npm ci`. Usar el `vercel.json` versionado con `VITE_API_URL=/api/demo`. El archivo `demo-private/index.html` debe estar únicamente en el artefacto de la función, mientras los recursos estáticos permanecen en `dist` con cero HTML público.
2. Preparar `VITE_EVALUATION_WORKFLOW=0` para la revisión compatible y, cuando se autorice la activación, otra compilación con `VITE_EVALUATION_WORKFLOW=1`. Mantener el origen canónico y las variables privadas de Production `DEMO_VERCEL_ORIGIN`, `DEMO_RENDER_ORIGIN`, `DEMO_GATEWAY_KEY`, `DEMO_SESSION_SECRET` y `DEMO_VIEWERS_JSON`. Preservar `Referrer-Policy: same-origin` y las validaciones de origen y hostname.
3. Mantener el bloque de mantenimiento mientras se prepara Render con `EVALUATION_WORKFLOW=1`. Promover entonces el frontend compatible con ese valor y permitir acceso solo al propietario durante el ensayo. Probar HTML sin invitación, API sin cookie, 401 con cookie sin JWT, ambos roles, cuestionario de prueba, guardado, reanudación, resultado único y retirada de la última asignación. Si Render estaba inactivo, calentarlo mediante una visita manual y esperar la reactivación. Evitar peticiones artificiales en segundo plano.

## Retorno con cinco migraciones

1. Cerrar el acceso de demostración, conservar el inventario posterior y verificar las cinco migraciones.
2. Arrancar el mismo artefacto compatible con `EVALUATION_WORKFLOW=0` y promover su frontend compilado con `VITE_EVALUATION_WORKFLOW=0`. Las rutas nuevas quedan ocultas, las lecturas anteriores siguen disponibles y las participaciones ya gestionadas quedan bloqueadas para escrituras heredadas. Los cuestionarios personalizados dejan de mostrarse al estudiante y conservan sus datos. Las evaluaciones protegidas sin participación gestionada conservan el flujo anterior.
3. Cotejar las huellas de resultados, catálogo, versiones, progreso y autorizaciones. Mantener el mantenimiento si el retorno depende del componente defectuoso o si falla la aceptación. El SHA anterior de cuatro migraciones rechaza el contrato ampliado.
4. Dejar cualquier restauración en manos del operador autorizado. Evaluar y reconciliar todas las escrituras posteriores al respaldo antes de decidir. El migrador rechaza la reversión que eliminaría datos de la quinta migración. La restauración operativa sobre Neon exige autorización adicional.

La promoción, el cierre efectivo de acceso y la identidad y política comercial de cada proyecto se verifican en las consolas durante la ventana posterior. El ensayo local no verifica los permisos efectivos de las cuentas de proveedor.
