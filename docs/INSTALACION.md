# Instalación y recuperación del entorno de desarrollo

Referencia base y de retorno: `6823b658818297958824d2d652ae56ef0e8bd478`. El perfil nativo requiere un SHA aprobado que incluya la Fase 8.3.1. Use Linux o Bash en WSL con el Docker local autorizado. El perfil de servicio requiere GNU coreutils, Bash, Git, OpenSSL, GnuPG, iproute2, util-linux, curl 7.84 o posterior, Node.js 24 y npm 11. Se verificaron Node.js 24.22.3, npm 11.19.1, Docker 29.9.2 y PostgreSQL 17.12. Los lockfiles resuelven NestJS 11.1.19, TypeORM 0.3.28, React 19.2.5 y Vite 8.0.10.

## Preparación común

Seleccione explícitamente una ruta nueva o un checkout limpio del SHA aprobado y ejecute el setup de [Codex Cloud](CONFIGURACION_CODEX_CLOUD.md). Su auxiliar `operacion.sh` clona o valida el checkout, instala por lockfile, compila y genera un manifiesto privado para ambos artefactos. Use los mismos valores de `TESIS_APPROVED_REF`, `TESIS_REPO`, `TESIS_STATE`, `TESIS_OPERACION` y los puertos de API y frontend durante toda la preparación y operación. No se usa la punta de una rama como revisión. El arranque coordinado fija `HOST=127.0.0.1` en NestJS. Para un arranque manual privado, use `HOST=127.0.0.1 node dist/main.js` desde `backend` con la configuración privada cargada. Si se omite `HOST`, el servidor mantiene la escucha predeterminada de NestJS.

## A. Desarrollo desde cero

1. Cree el perfil desechable de este ejemplo antes de ejecutar la preparación común. Cada entorno se identifica por un nombre único y una etiqueta comprobada en el contenedor y el volumen. Use la misma terminal o cargue los mismos valores en cada paso. Compruebe previamente que los tres puertos están libres.

```bash
set +x
set -euo pipefail
umask 077
export TESIS_STATE="$(mktemp -d "$HOME/.tesis-local.XXXXXXXX")"
tag="${TESIS_STATE##*.}"
export TESIS_DB_CONTAINER="tesis-local-$tag" TESIS_DB_VOLUME="tesis-local-$tag"
export TESIS_DB_PORT=55433 TESIS_DB_USER=tesis_local TESIS_DB_NAME=tesis_local
export TESIS_API_PORT=3000 TESIS_WEB_PORT=5173
docker_local=(env -u DOCKER_HOST -u DOCKER_CONTEXT -u DOCKER_TLS -u DOCKER_TLS_VERIFY
  -u DOCKER_CERT_PATH docker --host=unix:///var/run/docker.sock)
for p in "$TESIS_DB_PORT" "$TESIS_API_PORT" "$TESIS_WEB_PORT"; do
  [[ -z "$(ss -H -ltn "sport = :$p")" ]]
done
openssl rand -hex 32 > "$TESIS_STATE/db-password"
openssl rand -hex 32 > "$TESIS_STATE/jwt-secret"
image=postgres@sha256:1eff563f6c868b9b433566e9f3cf6e5c79fbd3b95bf70ec7277d376cdbfc50d7
"${docker_local[@]}" pull "$image"
"${docker_local[@]}" volume create --label tesis.entorno=desechable "$TESIS_DB_VOLUME"
POSTGRES_PASSWORD="$(<"$TESIS_STATE/db-password")" "${docker_local[@]}" run -d \
  --name "$TESIS_DB_CONTAINER" --label tesis.entorno=desechable \
  -p "127.0.0.1:$TESIS_DB_PORT:5432" \
  --mount "type=volume,src=$TESIS_DB_VOLUME,dst=/var/lib/postgresql/data" \
  -e POSTGRES_PASSWORD -e POSTGRES_USER="$TESIS_DB_USER" -e POSTGRES_DB="$TESIS_DB_NAME" "$image"
"${docker_local[@]}" exec "$TESIS_DB_CONTAINER" pg_isready -h 127.0.0.1
```

2. Ejecute la preparación común en este perfil. Cuando PostgreSQL esté preparado, guarde el auxiliar de esta página como `aislado.sh` en un directorio privado. Ejecute `bash /ruta/privada/aislado.sh migrar`. Solo aplica migraciones cuando el destino etiquetado está vacío, sin otras conexiones y el prechequeo reconoce la base vacía. Debe registrar `Baseline1760000000000`, `EvaluationAttempts1760000001000`, `QuestionnairePublications1760000002000` y `PerformanceIndexes1760000003000`.
3. Si requiere un administrador sintético, ejecute una vez `bash /ruta/privada/aislado.sh administrador` desde una terminal privada. Verifica el destino y que no haya otro administrador. Ingrese la contraseña sin eco, con al menos 16 caracteres y hasta 72 bytes.
4. Ejecute el [arranque aprobado](CONFIGURACION_CODEX_CLOUD.md#instrucciones-completas-de-arranque). Verifique 200 del frontend y 401 anónimo. Con el administrador sintético, compruebe 201 para el acceso y 200 para el listado de cuestionarios. Las respuestas de autenticación quedan en el navegador privado.

## B. Reinicio o instalación sobre la base existente

1. Compruebe el contenedor, el volumen, el puerto, la base, la revisión aprobada y la disponibilidad de un respaldo recuperable. Reutilice las credenciales privadas y la cuenta existentes.
2. Compruebe la preparación con `bash "$TESIS_OPERACION" verificar`. Use el arranque coordinado. La identidad de ambas conexiones SQL y el esquema se verifican antes de servir la aplicación. Si falta algún componente, diagnostique la condición o siga el procedimiento de recuperación. Mantenga el perfil sin variables de aprovisionamiento.
3. Si el prechequeo detecta pendientes o incompatibilidad, mantenga la aplicación sin iniciar. Una migración sobre una base existente requiere la ventana, el respaldo y el permiso independiente descritos en el [procedimiento de migraciones](../backend/BASE_DATOS_MIGRACIONES.md).

## C. Recuperación tras perder el entorno

1. Confirme si se conservan contenedor y volumen. Si solo se detuvieron los procesos, siga el reinicio normal. Si se perdió el entorno, localice la copia externa cifrada, el SHA-256 inventariado y la custodia de la frase. Compruebe por separado la recuperación de las credenciales necesarias. [Custodia y rotación](CONFIGURACION_CODEX_CLOUD.md#postgresql-credenciales-y-respaldos)
2. Cree el destino aislado siguiendo únicamente el paso 1 de la instalación nueva. No ejecute migraciones, aprovisionamiento ni servicios antes de restaurar. El auxiliar verifica etiquetas, volumen, puerto, versión, base vacía y ausencia de otras conexiones. Debe existir un rol restaurador local con permiso para crear objetos y extensiones requeridas. Revise el inventario y los requisitos del dump antes del ensayo.
3. Indique `RESPALDO_GPG` (ruta privada) y `RESPALDO_SHA256` (huella esperada obtenida del inventario por separado). Ejecute `bash /ruta/privada/aislado.sh restaurar` con GnuPG y un *pinentry* privado. El auxiliar copia el cifrado a un directorio de modo `700` en `/dev/shm` y verifica esa copia. GPG debe terminar correctamente antes de que `pg_restore` reciba el archivo descifrado. La restauración es transaccional y ambos pasos deben pasar. El directorio privado se limpia al salir normalmente o ante señales controlables. Verifique espacio para el cifrado y el volcado descifrado, y una política de memoria e intercambio adecuada. Si se interrumpe con una señal no interceptable, revise los residuos privados del tmpfs antes de reintentar. Un error no valida la restauración.
4. Para el ensayo, `--no-owner --no-privileges` restaura con el rol local. Para una recuperación operativa, inventaríe roles, propietarios, membresías, ACL, extensiones y funciones de seguridad en el origen. Apruebe su recreación o mapeo de menor privilegio; valide propietarios y permisos y pruebe lectura, escritura autorizada y acceso denegado. Esta restauración desechable no reproduce la custodia de roles o credenciales de todo un clúster.
5. Compare inventario, huellas, secuencias, restricciones y migraciones con el respaldo. Prepare el SHA compatible y ejecute el prechequeo y arranque exclusivamente sobre la copia. Si el esquema queda pendiente, documente el plan; el cambio de destino operativo y cualquier migración requieren autorización posterior. Mantenga una copia externa, porque conservar el volumen en una misma instancia Docker no prueba que sobreviva a una recreación completa de Codex Cloud. La identidad de un destino persistente se autoriza por separado según la [configuración de Codex Cloud](CONFIGURACION_CODEX_CLOUD.md#autorizar-una-identidad-postgresql-tras-una-restauración); el auxiliar aislado no la registra.

El auxiliar conserva el mismo bloqueo exclusivo desde la comprobación del manifiesto hasta terminar la migración o el aprovisionamiento. El verificador hereda el descriptor y comprueba que pertenece al archivo de bloqueo del perfil, de modo que no abre un segundo bloqueo. La restauración también se ejecuta bajo el bloqueo del perfil aislado.

## Auxiliar completo `aislado.sh`

```bash
#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077
unset NODE_OPTIONS NODE_ENV
fail() { printf '%s\n' "$1" >&2; exit 1; }
[[ $# == 1 ]] || fail 'Uso: bash aislado.sh migrar|administrador|restaurar'
case "$1" in migrar|administrador|restaurar) mode=$1 ;; *) fail 'Modo inválido.' ;; esac
: "${TESIS_APPROVED_REF:?}" "${TESIS_REPO:?}" "${TESIS_STATE:?}" "${TESIS_DB_CONTAINER:?}"
: "${TESIS_DB_VOLUME:?}" "${TESIS_DB_PORT:?}" "${TESIS_DB_USER:?}" "${TESIS_DB_NAME:?}"
[[ "$TESIS_APPROVED_REF" =~ ^[0-9a-f]{40}$ &&
   "$TESIS_DB_CONTAINER" =~ ^tesis-local-[A-Za-z0-9]+$ &&
   "$TESIS_DB_VOLUME" == "$TESIS_DB_CONTAINER" &&
   "$TESIS_DB_PORT" =~ ^[1-9][0-9]{0,4}$ && "$TESIS_DB_PORT" != 55432 &&
   "$TESIS_DB_USER" == tesis_local && "$TESIS_DB_NAME" == tesis_local ]] ||
  fail 'Use exclusivamente el perfil PostgreSQL desechable.'
[[ -d "$TESIS_STATE" && ! -L "$TESIS_STATE" && -O "$TESIS_STATE" &&
   "$(stat -c %a "$TESIS_STATE")" == 700 ]] || fail 'Estado privado inválido.'
exec 9>>"$TESIS_STATE/operacion.lock"
flock -n -x 9 || fail 'El perfil aislado está en uso.'
if [[ "$mode" != restaurar ]]; then
  : "${TESIS_OPERACION:?}"
  bash "$TESIS_OPERACION" verificar-bajo-bloqueo
fi
db=(env -u DOCKER_HOST -u DOCKER_CONTEXT -u DOCKER_TLS -u DOCKER_TLS_VERIFY
  -u DOCKER_CERT_PATH docker --host=unix:///var/run/docker.sock)
for kind in container volume; do
  if [[ "$kind" == container ]]; then
    label=$("${db[@]}" container inspect -f '{{index .Config.Labels "tesis.entorno"}}' "$TESIS_DB_CONTAINER" 2>/dev/null) || label=
  else
    label=$("${db[@]}" volume inspect -f '{{index .Labels "tesis.entorno"}}' "$TESIS_DB_VOLUME" 2>/dev/null) || label=
  fi
  [[ "$label" == desechable ]] || fail 'El destino no está etiquetado como desechable.'
done
mount=$("${db[@]}" inspect -f '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Type}}:{{.Name}}:{{.RW}}{{end}}{{end}}' "$TESIS_DB_CONTAINER")
[[ "$mount" == "volume:$TESIS_DB_VOLUME:true" ]] || fail 'Volumen aislado incorrecto.'
[[ "$("${db[@]}" port "$TESIS_DB_CONTAINER" 5432/tcp)" == "127.0.0.1:$TESIS_DB_PORT" ]] ||
  fail 'El destino no usa el loopback aislado esperado.'
sql() {
  PGOPTIONS='-c default_transaction_read_only=on' "${db[@]}" exec -e PGOPTIONS "$TESIS_DB_CONTAINER" \
    psql -XqAt -v ON_ERROR_STOP=1 -U "$TESIS_DB_USER" -d "$TESIS_DB_NAME" -c "$1"
}
[[ "$(sql "SELECT current_database(), current_setting('server_version_num')")" == 'tesis_local|170012' ]] ||
  fail 'Base o versión inesperada.'
if [[ "$mode" != administrador ]]; then
  [[ "$(sql "SELECT
    (SELECT count(*) FROM pg_namespace WHERE nspname NOT IN ('pg_catalog','information_schema','public') AND nspname !~ '^pg_(toast|temp_)') +
    (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace) +
    (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace) +
    (SELECT count(*) FROM pg_type WHERE typnamespace='public'::regnamespace) +
    (SELECT count(*) FROM pg_extension WHERE extname <> 'plpgsql')")" == 0 ]] ||
    fail 'El destino aislado no está vacío.'
fi
[[ "$(sql "SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid()")" == 0 ]] ||
  fail 'Hay otras conexiones en la base aislada.'
if [[ "$mode" == restaurar ]]; then
  : "${RESPALDO_GPG:?}" "${RESPALDO_SHA256:?}"
  [[ -f "$RESPALDO_GPG" && "$RESPALDO_SHA256" =~ ^[0-9a-f]{64}$ ]] || fail 'Respaldo o huella inválidos.'
  [[ "$(stat -f -c %T /dev/shm)" == tmpfs ]] || fail 'Falta un tmpfs para la custodia de restauración.'
  stage=$(mktemp -d /dev/shm/tesis-restore.XXXXXXXX)
  trap 'rm -rf -- "$stage"' EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  cat -- "$RESPALDO_GPG" > "$stage/respaldo.gpg" || fail 'No se pudo copiar el respaldo a custodia privada.'
  actual=$(sha256sum < "$stage/respaldo.gpg")
  [[ "${actual%% *}" == "$RESPALDO_SHA256" ]] || fail 'El SHA-256 del respaldo no coincide.'
  gpg --decrypt -- "$stage/respaldo.gpg" > "$stage/respaldo.dump" ||
    fail 'GPG no autenticó y descifró completamente el respaldo.'
  "${db[@]}" exec -i "$TESIS_DB_CONTAINER" pg_restore --exit-on-error --single-transaction \
    --no-owner --no-privileges -U "$TESIS_DB_USER" -d "$TESIS_DB_NAME" < "$stage/respaldo.dump" ||
    fail 'pg_restore falló; la restauración no es válida.'
  exit 0
fi
[[ "$(git -C "$TESIS_REPO" rev-parse HEAD)" == "$TESIS_APPROVED_REF" &&
   -z "$(git -C "$TESIS_REPO" status --porcelain=v1 --untracked-files=all)" ]] ||
  fail 'Checkout de migración fuera de la revisión aprobada.'
[[ -s "$TESIS_STATE/preparacion.manifest" ]] || fail 'Ejecute la preparación aprobada.'
for file in db-password jwt-secret; do
  path="$TESIS_STATE/$file"
  [[ -f "$path" && ! -L "$path" && -O "$path" && -s "$path" ]] ||
    fail 'Falta un archivo privado.'
  case "$(stat -c %a "$path")" in 400|600) ;; *) fail 'Permisos de credencial inseguros.' ;; esac
done
export DB_HOST=127.0.0.1 DB_PORT="$TESIS_DB_PORT" DB_USER="$TESIS_DB_USER" DB_NAME="$TESIS_DB_NAME"
export DB_PASSWORD="$(<"$TESIS_STATE/db-password")" JWT_SECRET="$(<"$TESIS_STATE/jwt-secret")"
export INITIAL_ADMIN_EMAIL= INITIAL_ADMIN_PASSWORD=
cd "$TESIS_REPO/backend"
read_sql="SELECT current_database(), current_setting('server_version_num'), system_identifier::text,
  extract(epoch FROM pg_postmaster_start_time())::text FROM pg_control_system()"
inside=$(sql "$read_sql")
outside=$(node - "$read_sql" <<'NODE'
const { Client } = require('pg');
const e = process.env;
const db = new Client({
  host: e.DB_HOST, port: Number(e.DB_PORT), user: e.DB_USER, database: e.DB_NAME,
  password: e.DB_PASSWORD, connectionTimeoutMillis: 5000,
  options: '-c default_transaction_read_only=on -c statement_timeout=5000',
});
(async () => {
  try {
    await db.connect();
    const { rows: [row] } = await db.query({ text: process.argv[2], rowMode: 'array' });
    process.stdout.write(row.join('|'));
  } finally {
    await db.end();
  }
})().catch(() => { process.exitCode = 1; });
NODE
) || fail 'No se pudo verificar el destino desde la conexión del migrador.'
[[ -n "$inside" && "$inside" == "$outside" ]] || fail 'El migrador apunta a otra instancia.'
state_msg=$(node dist/database/migrate.js --check)
if [[ "$mode" == migrar ]]; then
  [[ "$state_msg" == 'Base vacía compatible. Hay migraciones pendientes.' ]] ||
    fail 'El prechequeo no confirmó una base vacía.'
  node dist/database/migrate.js
  [[ "$(node dist/database/migrate.js --check)" == 'Esquema compatible. Sin migraciones pendientes.' ]]
  exit $?
fi
[[ "$state_msg" == 'Esquema compatible. Sin migraciones pendientes.' &&
   "$(sql "SELECT count(*) FROM users WHERE rol='admin'")" == 0 ]] ||
  fail 'El destino ya tiene administrador o su esquema no está listo.'
read -rp 'Correo de desarrollo: ' INITIAL_ADMIN_EMAIL
read -rsp 'Contraseña de desarrollo: ' INITIAL_ADMIN_PASSWORD
printf '\n'
export INITIAL_ADMIN_EMAIL INITIAL_ADMIN_PASSWORD
node <<'NODE'
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('./dist/app.module');
NestFactory.createApplicationContext(AppModule, { logger: false, abortOnError: false })
  .then(app => app.close())
  .catch(() => { console.error('No se pudo inicializar la cuenta.'); process.exitCode = 1; });
NODE
```

## Pruebas y diagnóstico

```bash
npm --prefix backend test -- --runInBand
npm --prefix backend run test:e2e -- --runInBand
npm --prefix backend run test:e2e:host
npm --prefix backend run test:cov -- --runInBand
(cd backend && npm exec -- eslint "{src,apps,libs,test}/**/*.ts")
npm --prefix frontend run lint
```

La integración crea PostgreSQL desechable. El lint de backend indicado omite correcciones automáticas. Ante un problema de PATH, verifique Node y npm en la misma sesión. Si el manifiesto no coincide, preserve los artefactos para diagnóstico y prepare de nuevo en un checkout limpio. Para HTTP 401 después de autenticarse, revise expiración, URL de API y origen exacto. Un código 0 del prechequeo acompañado de un mensaje de pendientes no autoriza el arranque.

[Índice del proyecto](../README.md) · [Configuración de Codex Cloud](CONFIGURACION_CODEX_CLOUD.md)
