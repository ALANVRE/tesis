# Configuración operativa propuesta para Codex Cloud

Propuesta para revisión externa de la Fase 8.3.1. El SHA base y de retorno es `6823b658818297958824d2d652ae56ef0e8bd478`. La configuración nativa de `HOST` está implementada en el checkout de trabajo. Cuando se autoricen un commit y una revisión para activación, use su SHA completo en `TESIS_APPROVED_REF`. La publicación y la activación requieren autorización separada.

## Configuración consultada

El conector mostró los textos del borrador vinculado, cuya versión base coincide con la publicada. La instancia usa esa versión. El conector carece de una vista separada de los textos publicados que permita confirmar igualdad literal. El setup consultado ejecuta `npm ci`, descarga PostgreSQL y genera un auxiliar que puede recrear un contenedor o generar credenciales si faltan. La guía consultada usa `start:dev` y Vite en desarrollo. La configuración observada utiliza PostgreSQL 17.12, el contenedor `tesis-dev-postgres`, los volúmenes `tesis-dev-postgres-data` y `tesis-dev-backups`, y tres puertos privados (55432, 3000 y 5173).

## Selección de revisión y preparación

La ruta histórica `/workspace/tesis` apunta a Fase 5.1. La propuesta exige **una ruta absoluta explícita** y un SHA completo en `TESIS_APPROVED_REF`. El perfil puede reutilizar un checkout limpio del SHA o señalar una ruta nueva. `seleccionar` clona en la ruta nueva y cambia a ese commit en modo detached. Si ya existe un directorio, solo lo valida. Si falla un clonado, preserve la ruta parcial y use otra después de diagnosticar. Jamás use el checkout documental para preparar el servicio.

En una futura versión aprobada, actualice el único valor de `TESIS_APPROVED_REF` en el perfil privado común, seleccione una ruta nueva, prepare de nuevo y pruebe la compatibilidad con PostgreSQL. Los nombres de rama sirven para localizar el repositorio; su punta no decide qué se ejecuta. Puede conservar una copia del perfil **sin credenciales** junto a la configuración autorizada.

Los comandos comprueban todo el checkout, incluido el lockfile raíz y los archivos de configuración. Rechazan cambios preparados, rastreados y no rastreados, marcas del índice que pueden ocultarlos y archivos ignorados fuera de las carpetas generadas permitidas. Un `.env.local` ignorado es motivo de rechazo. Los directorios permitidos son `backend/node_modules`, `frontend/node_modules` y los dos `dist`; npm repuebla dependencias desde los lockfiles. Use el Git local y el binario npm de confianza, y mantenga acceso restringido al checkout y sus dependencias.

La preparación invalida el manifiesto anterior después de adquirir el bloqueo. Requiere que no existan los dos `dist` previos y nunca los borra. Si quedaron salidas de un intento fallido, elija un checkout nuevo o archive manualmente ambos directorios **fuera del checkout** cuando esté fuera de servicio. Los resultados satisfactorios, el SHA, ruta canónica, directorio Git, dispositivo e inodo, versiones de Node y npm, puertos de aplicación, huellas de los tres lockfiles y huellas de todos los archivos de ambos `dist` quedan en un manifiesto privado publicado por renombrado atómico. El arranque lo recalcula antes de abrir puertos. El manifiesto comprueba integridad ante cambios accidentales, no es una firma contra el operador o un usuario que tenga acceso de escritura al estado. También se coteja el contenido de todos los archivos regulares de `backend/node_modules` y `frontend/node_modules` y el destino de sus enlaces. Los enlaces rotos o externos se rechazan. El cotejo detecta contenido añadido, eliminado o cambiado desde el build y aumenta el trabajo de lectura al arrancar. No audita vulnerabilidades, permisos de archivos ni cambios posteriores al arranque. Respete un checkout de solo trabajo del operador y proteja el manifiesto; el control no defiende contra quien pueda reescribir simultáneamente los archivos y el propio manifiesto.

## Perfil común propuesto completo

Conserve este bloque como `perfil.sh` junto al auxiliar `operacion.sh`, en un directorio privado de operaciones. Mantenga una copia de ambos textos dentro de las instrucciones aprobadas de Cloud para poder volver a materializarlos si se recrea la instancia. El perfil contiene rutas y parámetros operativos, no credenciales. Los dos puntos de entrada reciben la misma ruta de confianza en `TESIS_PROFILE`, por ejemplo `/workspace/.tesis-operacion/perfil.sh`, y el mismo SHA elegido. El perfil nativo solo corresponde a un commit revisado que incluya `HOST`. El SHA de retorno corresponde al perfil anterior. Para un ensayo con puertos alternativos, use otro perfil y estado privado.

```bash
export TESIS_APPROVED_REF="${TESIS_APPROVED_REF:?Indique el SHA aprobado que incluye HOST nativo}"
export TESIS_REPO="${TESIS_REPO:-/workspace/tesis-aprobada-${TESIS_APPROVED_REF:0:8}}"
export TESIS_OPERACION=/workspace/.tesis-operacion/operacion.sh
export TESIS_STATE=/workspace/.tesis-dev
export TESIS_DB_CONTAINER=tesis-dev-postgres TESIS_DB_VOLUME=tesis-dev-postgres-data
export TESIS_BACKUP_VOLUME=tesis-dev-backups TESIS_PG_VERSION_NUM=170012
export TESIS_DB_PORT=55432 TESIS_DB_USER=tesis TESIS_DB_NAME=uleampsico_db
export TESIS_API_PORT=3000 TESIS_WEB_PORT=5173
```

## Setup propuesto completo

Después de una autorización futura, seleccione el perfil de confianza con `TESIS_PROFILE` y ejecute este bloque. El directorio de estado ya debe existir con modo `700`. Si falta tras perder la instancia, siga recuperación antes de arrancar. Para un ensayo se puede preparar un estado privado independiente.

```bash
#!/usr/bin/env bash
set +x
set -euo pipefail
: "${TESIS_PROFILE:?Indique la ruta privada del perfil compartido}"
source "$TESIS_PROFILE"
: "${TESIS_OPERACION:?Falta la ruta privada al auxiliar operacion.sh}"
bash "$TESIS_OPERACION" seleccionar
bash "$TESIS_OPERACION" preparar
```

El auxiliar usa npm con sus fuentes configuradas y conserva la verificación de integridad de los lockfiles. La caché es una alternativa cuando está completa y es de confianza. No hay rutas a `/workspace/scratch`. Tanto preparación como arranque verifican disponibilidad de herramientas y requieren Node.js 24, npm 11 y curl compatible con `%header{…}` (desde 7.84.0). En SSH, compruebe el `PATH` de esa sesión e inicialice el gestor de versiones ya aprobado si hace falta.

## Instrucciones completas de arranque

1. Indique en `TESIS_PROFILE` el mismo archivo privado utilizado en el setup. Confirme que los puertos corresponden al perfil y qué servicios ya están activos. Use una sesión supervisada. Una segunda sesión con el mismo estado queda bloqueada por `flock`.
2. Inicie ambos procesos con un solo supervisor, conservando el orden API → frontend:

```bash
#!/usr/bin/env bash
set +x
set -euo pipefail
: "${TESIS_PROFILE:?Indique la ruta privada del perfil compartido}"
source "$TESIS_PROFILE"
: "${TESIS_OPERACION:?Falta la ruta privada al auxiliar operacion.sh}"
bash "$TESIS_OPERACION" arrancar
```

3. Desde otra terminal, verifique las direcciones y estados. Ajuste esos tres puertos a los valores del mismo perfil si está probando uno alternativo.

```bash
curl -sS -o /dev/null -w 'Frontend HTTP %{http_code}\n' http://127.0.0.1:5173/
curl -sS -o /dev/null -w 'API HTTP %{http_code}\n' http://127.0.0.1:3000/api/tests
ss -H -ltn '( sport = :3000 or sport = :5173 or sport = :55432 )'
```

4. Espere el mensaje de servicios verificados. El navegador privado debe devolver frontend 200, API sin sesión 401 y, con una cuenta autorizada, cargar los cuestionarios. El supervisor arranca Vite en modo `preview` para servir **los artefactos del manifiesto**. Es un servicio privado de desarrollo, no el servidor de producción.

El supervisor comprueba primero que los puertos estén libres. Luego verifica los PID de sus propios hijos, el directorio mediante `/proc`, el propietario de cada socket mediante `ss`, el binding exacto, HTTP y los dos orígenes CORS mediante preflight. Un 401 de otro proceso no es suficiente. Si un hijo falla o se cierra la sesión, limpia solo sus propios hijos. Los PID se mantienen en memoria, sin archivo persistente. Use un único `TESIS_STATE` para cada servicio. El bloqueo es por perfil; los puertos exclusivos y el rechazo de sockets ajenos protegen frente a perfiles de aplicación superpuestos. No comparta directorios de salida de un checkout entre servicios con estados distintos. El build incorpora la URL del puerto API del perfil y el manifiesto rechaza otra combinación API/web.

## Auxiliar completo `operacion.sh`

```bash
#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077
export LC_ALL=C
unset NODE_ENV NODE_OPTIONS

fail() { printf '%s\n' "$1" >&2; exit 1; }
[[ $# == 1 ]] || fail 'Uso: bash operacion.sh seleccionar|preparar|verificar|arrancar'
mode=$1
case "$mode" in seleccionar|preparar|verificar|verificar-bajo-bloqueo|arrancar) ;; *) fail 'Modo inválido.' ;; esac
for tool in git node npm docker flock stat realpath find sort xargs sha256sum cmp mkdir mktemp mv rm ss curl sleep awk readlink env; do
  command -v "$tool" >/dev/null || fail "Falta $tool en el PATH de esta sesión."
done
[[ "$(node -p 'process.versions.node.split(".")[0]')" == 24 && "$(npm --version)" == 11.* ]] ||
  fail 'Este procedimiento requiere Node.js 24 y npm 11.'
curl_ver=$(curl --version | awk 'NR == 1 { print $2 }')
[[ "$curl_ver" =~ ^([0-9]+)\.([0-9]+)\. ]] &&
  ((10#${BASH_REMATCH[1]} > 7 || (10#${BASH_REMATCH[1]} == 7 && 10#${BASH_REMATCH[2]} >= 84))) ||
  fail 'Este procedimiento requiere curl 7.84 o posterior.'
[[ "${TESIS_APPROVED_REF:-}" =~ ^[0-9a-f]{40}$ ]] || fail 'Indique el SHA aprobado completo en TESIS_APPROVED_REF.'
[[ "${TESIS_REPO:-}" == /* && "$TESIS_REPO" != */ ]] || fail 'Indique una ruta absoluta sin barra final en TESIS_REPO.'
state=${TESIS_STATE:-/workspace/.tesis-dev}
[[ -d "$state" && ! -L "$state" && -O "$state" && "$(stat -c %a "$state")" == 700 ]] ||
  fail 'El estado privado debe existir, pertenecer al operador y tener modo 700.'
state=$(realpath -e -- "$state")
dest=$(realpath -m -- "$TESIS_REPO")
[[ "$state/" != "$dest/"* && "$dest/" != "$state/"* ]] || fail 'Separe el checkout del estado privado.'
lock_path="$state/operacion.lock"
if [[ "$mode" == verificar-bajo-bloqueo ]]; then
  [[ "$lock_path" -ef "/proc/$$/fd/9" ]] || fail 'Falta el descriptor compartido del bloqueo.'
else
  exec 9>>"$lock_path"
fi
flock -n -x 9 || fail 'Otra preparación o sesión de servicio usa este estado.'
manifest="$state/preparacion.manifest"
if [[ "$mode" == preparar ]]; then rm -f -- "$manifest"; fi

if [[ "$mode" == seleccionar && ! -e "$TESIS_REPO" && ! -L "$TESIS_REPO" ]]; then
  mkdir -- "$TESIS_REPO" || fail 'No se pudo reservar una ruta nueva.'
  git clone --no-checkout https://github.com/ALANVRE/tesis.git "$TESIS_REPO"
  if ! git -C "$TESIS_REPO" cat-file -e "$TESIS_APPROVED_REF^{commit}" 2>/dev/null; then
    git -C "$TESIS_REPO" fetch --no-tags origin "$TESIS_APPROVED_REF"
  fi
  git -C "$TESIS_REPO" -c core.hooksPath=/dev/null switch --detach "$TESIS_APPROVED_REF"
fi
[[ -d "$TESIS_REPO" && ! -L "$TESIS_REPO" ]] || fail 'Falta el checkout; use seleccionar con una ruta nueva.'
repo=$(realpath -e -- "$TESIS_REPO")
cd "$repo"
guard_checkout() {
  [[ "$(git rev-parse --show-toplevel)" == "$repo" &&
     "$(git rev-parse HEAD)" == "$TESIS_APPROVED_REF" ]] || fail 'Checkout distinto de la revisión aprobada.'
  [[ -z "$(git -c core.fsmonitor=false -c core.untrackedCache=false status --porcelain=v1 --untracked-files=all --ignore-submodules=none)" ]] ||
    fail 'Checkout con archivos modificados, preparados o nuevos; revíselo sin eliminar archivos.'
  git ls-files -v | awk 'substr($0,1,1) ~ /[a-zS]/ { bad=1 } END { exit bad }' ||
    fail 'El índice tiene marcas que pueden ocultar cambios del checkout.'
  git ls-files -z --others --ignored --exclude-standard --directory |
    while IFS= read -r -d '' path; do
      case "$path" in
        backend/node_modules/|frontend/node_modules/|backend/dist/|frontend/dist/) ;;
        *) fail 'Hay archivos ignorados fuera de las carpetas generadas permitidas.' ;;
      esac
    done
  for path in backend frontend backend/node_modules frontend/node_modules backend/dist frontend/dist; do
    [[ ! -L "$path" ]] || fail 'Una carpeta de código, dependencias o artefactos es un enlace simbólico.'
  done
}
guard_checkout
if [[ "$mode" == seleccionar ]]; then
  printf 'Checkout aprobado y limpio: %s\n' "$repo"
  exit 0
fi

export PORT=${TESIS_API_PORT:-3000}
web_port=${TESIS_WEB_PORT:-5173}
export DB_HOST=127.0.0.1 DB_PORT=${TESIS_DB_PORT:-55432}
for port in "$PORT" "$web_port" "$DB_PORT"; do
  [[ "$port" =~ ^[1-9][0-9]{0,4}$ ]] && ((port <= 65535)) || fail 'Puerto inválido.'
done
[[ "$PORT" != "$web_port" && "$PORT" != "$DB_PORT" && "$web_port" != "$DB_PORT" ]] ||
  fail 'Los puertos deben ser distintos.'
export VITE_API_URL="http://127.0.0.1:$PORT/api"
export CORS_ORIGIN="http://127.0.0.1:$web_port,http://localhost:$web_port"
candidate=
api_pid= web_pid=
cleanup() {
  local pid
  for pid in "$web_pid" "$api_pid"; do
    if [[ -n "$pid" ]] && jobs -pr | awk -v target="$pid" '$1 == target { f=1 } END { exit !f }'; then
      kill "$pid" 2>/dev/null || true
      wait "$pid" 2>/dev/null || true
    fi
  done
  if [[ -n "$candidate" ]]; then rm -f -- "$candidate"; fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

write_manifest() {
  local dir invalid link target
  printf 'ref=%s\ncheckout=%s\ngit_dir=%s\ncheckout_device_inode=%s\nnode=%s\nnpm=%s\n' \
    "$TESIS_APPROVED_REF" "$repo" "$(git rev-parse --absolute-git-dir)" "$(stat -c '%d:%i' .)" \
    "$(node --version)" "$(npm --version)"
  printf 'api=%s\napi_host=127.0.0.1\nweb_port=%s\nbackend_build=ok\nfrontend_build=ok\n' "$VITE_API_URL" "$web_port"
  sha256sum -- package-lock.json backend/package-lock.json frontend/package-lock.json
  for dir in backend/dist frontend/dist; do
    [[ -d "$dir" && ! -L "$dir" ]] || fail 'Falta un directorio de artefactos.'
    invalid=$(find "$dir" ! -type d ! -type f -print -quit)
    [[ -z "$invalid" ]] || fail 'Hay un artefacto que no es un archivo regular.'
    find "$dir" -type f -print0 | sort -z | xargs -0 -r sha256sum --
  done
  for dir in backend/node_modules frontend/node_modules; do
    [[ -d "$dir" && ! -L "$dir" ]] || fail 'Falta un árbol de dependencias.'
    invalid=$(find "$dir" ! -type d ! -type f ! -type l -print -quit)
    [[ -z "$invalid" ]] || fail 'Tipo de archivo no admitido en dependencias.'
    find "$dir" -type f -print0 | sort -z | xargs -0 -r sha256sum --
    find "$dir" -type l -print0 | sort -z |
      while IFS= read -r -d '' link; do
        target=$(realpath -e -- "$link") || fail 'Enlace de dependencias roto.'
        [[ "$target" == "$repo/$dir/"* ]] || fail 'Enlace de dependencias fuera de su árbol.'
        printf 'link %q ' "$link"
        readlink -z -- "$link" | sha256sum
      done
  done
}
check_artifacts() {
  [[ -s backend/dist/main.js && -s backend/dist/database/migrate.js && -s frontend/dist/index.html ]] ||
    fail 'Faltan artefactos de entrada.'
}
if [[ "$mode" == preparar ]]; then
  [[ ! -e backend/dist && ! -e frontend/dist ]] ||
    fail 'Quedan artefactos previos. Prepare otro checkout limpio o archive manualmente ambos dist.'
  npm --prefix backend ci --include=dev --no-audit --no-fund
  npm --prefix frontend ci --include=dev --no-audit --no-fund
  npm --prefix backend run build
  npm --prefix frontend run build
  guard_checkout
  check_artifacts
  candidate=$(mktemp "$state/preparacion.XXXXXXXX")
  write_manifest >"$candidate"
  mv -T -- "$candidate" "$manifest"
  candidate=
  printf 'Preparación completa y manifiesto emitido.\n'
  exit 0
fi

check_artifacts
[[ -f "$manifest" && ! -L "$manifest" && -O "$manifest" && "$(stat -c %a "$manifest")" == 600 ]] ||
  fail 'No existe un manifiesto privado de una preparación completa.'
candidate=$(mktemp "$state/verificacion.XXXXXXXX")
write_manifest >"$candidate"
cmp -s -- "$manifest" "$candidate" || fail 'El manifiesto no coincide con el checkout, perfil, artefactos o dependencias.'
if [[ "$mode" == verificar || "$mode" == verificar-bajo-bloqueo ]]; then
  printf 'Artefactos y manifiesto verificados.\n'
  exit 0
fi
for port in "$PORT" "$web_port"; do
  listeners=$(ss -H -ltn "sport = :$port")
  [[ -z "$listeners" ]] || fail "Puerto $port ocupado; identifique el proceso sin detenerlo automáticamente."
done

container=${TESIS_DB_CONTAINER:-tesis-dev-postgres}
volume=${TESIS_DB_VOLUME:-tesis-dev-postgres-data}
backups=${TESIS_BACKUP_VOLUME:-tesis-dev-backups}
pg_version=${TESIS_PG_VERSION_NUM:-170012}
[[ "$pg_version" == 170012 ]] || fail 'Versión PostgreSQL no ensayada ni aprobada para esta propuesta.'
export DB_USER=${TESIS_DB_USER:-tesis} DB_NAME=${TESIS_DB_NAME:-uleampsico_db}
export JWT_EXPIRES_IN=1h INITIAL_ADMIN_EMAIL= INITIAL_ADMIN_PASSWORD=
docker_local=(env -u DOCKER_HOST -u DOCKER_CONTEXT -u DOCKER_TLS -u DOCKER_TLS_VERIFY
  -u DOCKER_CERT_PATH docker --host=unix:///var/run/docker.sock)
"${docker_local[@]}" info --format '{{.ServerVersion}}' >/dev/null || fail 'Docker local inaccesible.'
for file in db-password jwt-secret; do
  path="$state/$file"
  [[ -f "$path" && ! -L "$path" && -O "$path" && -s "$path" ]] ||
    fail 'Falta un archivo de credencial privada.'
  case "$(stat -c %a "$path")" in 400|600) ;; *) fail 'Permisos de credencial privada inseguros.' ;; esac
done
identity_file="$state/postgres.identity"
[[ -f "$identity_file" && ! -L "$identity_file" && -O "$identity_file" ]] ||
  fail 'Falta la identidad PostgreSQL previamente autorizada.'
case "$(stat -c %a "$identity_file")" in 400|600) ;; *) fail 'Permisos de identidad privada inseguros.' ;; esac
expected_identity=$(<"$identity_file")
[[ "$expected_identity" =~ ^[a-zA-Z0-9_]+\|[0-9]+\|[0-9]+$ &&
   "${expected_identity%%|*}" == "$DB_NAME" ]] || fail 'Formato de identidad PostgreSQL inválido.'
DB_PASSWORD=$(<"$state/db-password")
JWT_SECRET=$(<"$state/jwt-secret")
export DB_PASSWORD JWT_SECRET
node -e 'if (!process.env.DB_PASSWORD.trim() || Buffer.byteLength(process.env.JWT_SECRET) < 32 || process.env.JWT_SECRET.trim() !== process.env.JWT_SECRET) process.exit(1)' ||
  fail 'Configuración de credenciales inválida.'
"${docker_local[@]}" volume inspect "$volume" >/dev/null 2>&1 || fail 'Falta el volumen de datos original.'
if ! "${docker_local[@]}" volume inspect "$backups" >/dev/null 2>&1; then
  printf 'Aviso: volumen de respaldos no verificado; revise la custodia externa.\n' >&2
fi
mount=$("${docker_local[@]}" container inspect -f '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Type}}:{{.Name}}:{{.RW}}{{end}}{{end}}' "$container" 2>/dev/null) ||
  fail 'Falta el contenedor PostgreSQL original.'
[[ "$mount" == "volume:$volume:true" ]] || fail 'Contenedor o volumen de datos incorrecto.'
binding=$("${docker_local[@]}" container inspect -f '{{range (index .HostConfig.PortBindings "5432/tcp")}}{{.HostIp}}:{{.HostPort}}{{println}}{{end}}' "$container")
[[ "$binding" == "127.0.0.1:$DB_PORT" ]] || fail 'Puerto PostgreSQL distinto del loopback aprobado.'
if [[ "$("${docker_local[@]}" container inspect -f '{{.State.Running}}' "$container")" != true ]]; then
  "${docker_local[@]}" start "$container" >/dev/null || fail 'No pudo iniciarse el contenedor existente.'
fi

identity_sql="SELECT current_database(), current_setting('server_version_num'), system_identifier::text,
  (SELECT oid::text FROM pg_database WHERE datname=current_database()),
  extract(epoch FROM pg_postmaster_start_time())::text, pg_is_in_recovery()
  FROM pg_control_system()"
internal=
for ((attempt=1; attempt<=20; attempt++)); do
  if internal=$(PGPASSWORD="$DB_PASSWORD" PGCONNECT_TIMEOUT=3     PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=5000'     "${docker_local[@]}" exec -e PGPASSWORD -e PGCONNECT_TIMEOUT -e PGOPTIONS "$container"       psql -XqAt -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -c "$identity_sql" 2>/dev/null); then
    break
  fi
  sleep 1
done
IFS='|' read -r name ver system oid started replica <<<"$internal"
[[ "$name" == "$DB_NAME" && "$ver" == "$pg_version" && "$system" =~ ^[0-9]+$ &&
   "$oid" =~ ^[0-9]+$ && "$started" =~ ^[0-9]+\.[0-9]+$ && "$replica" == f ]] ||
  fail 'No se pudo identificar PostgreSQL, su versión o el primario autorizado.'
cd "$repo/backend"
external=$(node - "$identity_sql" <<'NODE'
const { Client } = require('pg');
const e = process.env;
const client = new Client({
  host: e.DB_HOST, port: Number(e.DB_PORT), user: e.DB_USER,
  database: e.DB_NAME, password: e.DB_PASSWORD, connectionTimeoutMillis: 5000,
  options: '-c default_transaction_read_only=on -c statement_timeout=5000',
});
(async () => {
  try {
    await client.connect();
    const { rows: [row] } = await client.query({ text: process.argv[2], rowMode: 'array' });
    process.stdout.write(row.map(value => value === false ? 'f' : value === true ? 't' : value).join('|'));
  } finally {
    await client.end();
  }
})().catch(() => { process.exitCode = 1; });
NODE
) || fail 'No se pudo identificar PostgreSQL por la conexión del backend.'
[[ "$internal" == "$external" ]] || fail 'La conexión de NestJS apunta a otra instancia PostgreSQL.'
[[ "$name|$system|$oid" == "$expected_identity" ]] ||
  fail 'La identidad PostgreSQL no coincide con la previamente autorizada.'
state_msg=$(node dist/database/migrate.js --check) || fail 'Falló el prechequeo oficial.'
[[ "$state_msg" == 'Esquema compatible. Sin migraciones pendientes.' ]] ||
  fail "Arranque cancelado. $state_msg"

own_listener() {
  local pid=$1 port=$2 cwd=$3 sockets
  [[ "$(readlink -e "/proc/$pid/cwd")" == "$cwd" ]] || return 1
  sockets=$(ss -H -ltnp "sport = :$port") || return 1
  [[ -n "$sockets" ]] || return 1
  awk -v address="127.0.0.1:$port" -v owner="pid=$pid," '
    $4 != address || !index($0, owner) { bad=1 } END { exit (bad || NR != 1) }
  ' <<<"$sockets"
}
wait_http() {
  local pid=$1 port=$2 cwd=$3 path=$4 expected=$5 result
  for ((attempt=1; attempt<=40; attempt++)); do
    kill -0 "$pid" 2>/dev/null || return 1
    if own_listener "$pid" "$port" "$cwd"; then
      result=$(curl -s --max-time 2 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port$path") || result=
      if [[ "$result" == "$expected" ]] && own_listener "$pid" "$port" "$cwd"; then return 0; fi
    fi
    sleep .5
  done
  return 1
}
HOST=127.0.0.1 node dist/main.js 9>&- &
api_pid=$!
wait_http "$api_pid" "$PORT" "$repo/backend" /api/tests 401 ||
  fail 'El backend propio no confirmó PID, directorio, puerto y HTTP esperado.'
cd "$repo/frontend"
env -u DB_PASSWORD -u JWT_SECRET node node_modules/vite/bin/vite.js preview   --host 127.0.0.1 --port "$web_port" --strictPort 9>&- &
web_pid=$!
wait_http "$web_pid" "$web_port" "$repo/frontend" / 200 ||
  fail 'El frontend propio no confirmó PID, directorio, puerto y HTTP esperado.'
for origin in "http://127.0.0.1:$web_port" "http://localhost:$web_port"; do
  cors=$(curl -fsS --max-time 5 -X OPTIONS -H "Origin: $origin"     -H 'Access-Control-Request-Method: GET' -o /dev/null -w '%header{access-control-allow-origin}'     "http://127.0.0.1:$PORT/api/tests") || fail 'Falló la comprobación CORS.'
  [[ "$cors" == "$origin" ]] || fail 'CORS distinto del origen autorizado.'
done
own_listener "$api_pid" "$PORT" "$repo/backend" &&
  own_listener "$web_pid" "$web_port" "$repo/frontend" || fail 'Cambió la identidad de un servicio.'
printf 'Servicios verificados: revisión %s, NestJS PID %s y Vite PID %s.\n' \
  "$TESIS_APPROVED_REF" "$api_pid" "$web_pid"
wait -n "$api_pid" "$web_pid" || fail 'Un servicio terminó con error.'
fail 'Un servicio terminó; se detendrá su proceso compañero.'
```

## PostgreSQL, credenciales y respaldos

- Se inspecciona Docker por el socket local explícito y se verifica el nombre del contenedor, volumen, montaje y puerto. Una consulta interna de solo lectura y otra por la conexión real del backend deben coincidir en nombre de la base, versión, identificador de sistema, OID de la base, hora de arranque del servidor e indicador de primario. Es una comprobación operativa que detecta un destino equivocado; un clon físico y un servidor manipulado quedan fuera de una garantía criptográfica. La coincidencia entre conexiones comprueba que ambas alcanzan la misma instancia en ese momento; una segunda comprobación compara nombre de base, `system_identifier` y OID con `postgres.identity`, un archivo privado del operador con modo `400` o `600`. La ausencia de este archivo o una diferencia bloquea el arranque. El script no registra identidades automáticamente. El prechequeo verifica el contrato de esquema y las cuatro migraciones. Los datos pueden cambiar legítimamente entre arranques.
- La cuenta de desarrollo tiene permiso para consultar `pg_control_system()`. Si una futura cuenta restringida carece de acceso, la comprobación falla. Revise un mecanismo aprobado de identidad o los permisos mínimos antes de cambiar el perfil. No se agregaron objetos a PostgreSQL.
- Solo se admite `server_version_num=170012`. Para un parche posterior de PostgreSQL 17, apruebe primero el digest y el número de versión, pruebe restauración, prechequeo, identidad y arranque aislado, y ajuste el valor permitido en la propuesta antes de adoptar el parche. El arranque no descarga, actualiza ni recrea PostgreSQL.
- Se verificó la existencia de los archivos privados locales `db-password` y `jwt-secret` (modo `600`) dentro del directorio privado (modo `700`). **No se verificó una copia externa de esos archivos.** La copia externa cifrada de datos fue verificada por el propietario en la Fase 7.1. El volumen local de respaldos existe y se inspeccionó sin montar ni leer su contenido.
- La falta del volumen de respaldos es **una advertencia de arranque**, porque no cambia el destino SQL ni la compatibilidad. Sí impide declarar preparada una operación de recuperación o mantenimiento si no hay copia externa cifrada verificable. El arranque jamás crea ese volumen. La falta del volumen de datos, por el contrario, bloquea el arranque.

| Elemento | Recuperación o rotación controlada |
| --- | --- |
| `DB_PASSWORD` | Recuperar el secreto original del gestor o custodia autorizada y cotejar el rol y el destino privado. Si no se puede recuperar, solicitar una ventana explícita para rotar el rol en el destino autorizado y actualizar de forma coordinada su archivo privado y consumidores. Verificar la conexión antes de reabrir. |
| `JWT_SECRET` | Recuperar la clave original de custodia autorizada si existe. Si se perdió o se comprometió, aprobar el reemplazo coordinado y reiniciar los componentes que firman o validan. Los usuarios deberán volver a autenticarse. |
| Credenciales administrativas | Usar la cuenta existente y el gestor autorizado. Si se perdió el acceso, validar identidad y autorizar por separado la recuperación de esa cuenta. Un restore puede recuperar el verificador almacenado, no la contraseña. Mantener desactivado el aprovisionamiento normal. |
| Frase de respaldo | Introducirla solo con el mecanismo privado. La custodia sigue siendo responsabilidad del propietario; no se verificó una segunda custodia de la frase. Si se pierde, el archivo no puede recuperarse por este procedimiento. Localice otra copia recuperable y acuerde un respaldo nuevo con custodia aprobada cuando corresponda. |

### Autorizar una identidad PostgreSQL tras una restauración

1. Mantenga detenido el perfil nuevo y valide el destino con un procedimiento independiente del script. Compruebe origen del respaldo, huella cifrada, contenedor, volumen, puerto local, conciliación de datos, secuencias y prechequeo con el SHA aprobado.
2. Consulte en modo de solo lectura, mediante una conexión al destino ya identificado. No copie la salida en Git, logs compartidos ni tickets.

```sql
SELECT current_database(), system_identifier,
       (SELECT oid FROM pg_database WHERE datname = current_database())
FROM pg_control_system();
```

3. Cuando el operador autorice expresamente esa identidad, conserve la anterior en custodia y coloque el nuevo registro de forma atómica en `$TESIS_STATE/postgres.identity` con modo `400` o `600`. Use una sola línea con formato `nombreBase|system_identifier|oid`. Una restauración lógica puede cambiar el identificador del clúster o el OID. Una copia física puede conservar ambos; por eso el cotejo de identidad complementa la validación del volumen y del respaldo.
4. Revalide prechequeo y permisos en el destino antes de activar el perfil. No registre como autorizado un destino desconocido para resolver un error de arranque.

## Recuperación y retorno

Si se conserva el contenedor, verifique su montaje y conexión y use el reinicio normal tras comprobar credenciales y artefactos. Si desaparece la instancia o el almacenamiento, compruebe primero el SHA-256 de la copia externa y recupere los secretos aprobados. Restaure en un destino desechable, compare inventario, secuencias, restricciones y migraciones y aplique el prechequeo con el SHA correspondiente. El ensayo documentado no sustituye el origen. Para autorizar un servicio restaurado deben estar verificados roles y ACL, inventario y punto de recuperación. [Instalación y recuperación aislada](/workspace/tesis-fase8/docs/INSTALACION.md)

Para un futuro retorno, preserve primero los textos de configuración anteriores, su checkout y su inventario. Si la versión nueva falla, detenga únicamente su supervisor. Verifique identidad de PostgreSQL, volumen, archivos privados, versión anterior, prechequeo, permisos y puertos antes de iniciar. Si se autoriza revertir una publicación, restaure esos textos mediante el editor autorizado y verifique frontend 200, API anónima 401 y acceso autenticado. El auxiliar histórico puede crear PostgreSQL o generar secretos al faltar sus archivos; si faltan, aplique recuperación antes de usarlo. Si hay incompatibilidad, mantenga el servicio afectado detenido y escale el diagnóstico. La restauración sobre un destino operativo requiere autorización separada.

## Configuración nativa de HOST

`backend/src/main.ts` valida `HOST` antes de crear NestJS. Si se define, debe ser una dirección IP literal válida, IPv4 o IPv6. Un valor vacío, un nombre DNS o una dirección inválida detienen el proceso con un mensaje que omite el valor recibido. Si se omite, NestJS conserva la llamada de escucha anterior. `0.0.0.0` y `::` son válidas y escuchan en todas las interfaces IPv4 e IPv6, respectivamente. En el entorno Linux probado, el comodín IPv6 acepta también IPv4 si el sistema permite doble pila. Para el perfil privado de Codex Cloud es obligatorio `HOST=127.0.0.1`.

El supervisor fija `HOST=127.0.0.1` al ejecutar `node dist/main.js`. El puerto, la verificación del PID y socket, el prechequeo y CORS conservan sus controles. El manifiesto registra la política de escucha. El perfil anterior y su manifiesto se conservan por separado para un retorno autorizado.

En el retorno, use el checkout íntegro del SHA base con sus artefactos y el perfil anterior que ya restringía la escucha. Primero verifique la compatibilidad del esquema. Omitir `HOST` solo reproduce el comportamiento anterior de NestJS y puede resultar en escucha comodín, por lo que no sustituye al arranque privado anterior. Verifique desde la sesión privada los tres sockets, el HTTP 200 del frontend, el 401 anónimo de la API y la sesión autorizada.

## Ensayos de la Fase 8.3

| Caso | Resultado observado en el entorno desechable |
| --- | --- |
| 1. Checkout incorrecto | Se rechazó un checkout de Fase 5.1. |
| 2. Checkout ausente | El arranque se detuvo. La selección preparó el SHA exacto en una ruta nueva, tanto desde GitHub como con un espejo local durante otro ensayo. |
| 3. Archivo de producción nuevo | Se rechazó un TypeScript no rastreado y, por separado, un `.env.local` ignorado. |
| 4. Referencia incorrecta | Se rechazó un SHA configurado que no coincidía con el checkout. |
| 5. Artefactos antiguos o alterados | Se rechazó un archivo modificado y un módulo compilado distinto de Fase 5.1. Al reponer el original, coincidió el manifiesto. |
| 6. Interrupción o fallo de build | Se interrumpió una preparación iniciada en `npm ci`; se invalidó el manifiesto anterior. Una compilación con un error TypeScript inducido también dejó el manifiesto ausente. |
| 7. Backend ajeno con 401 | NestJS real de Fase 5.1 devolvió 401 en el puerto de ensayo. El supervisor lo rechazó por puerto ocupado y el proceso ajeno siguió vivo hasta la limpieza del ensayo. |
| 8. Arranques concurrentes | El segundo intento con el mismo estado se rechazó mientras el primero seguía activo. |
| 9. Contenedor o volumen incorrecto | Se rechazaron ambos destinos por separado. |
| 10. Credencial ausente | Se rechazó el arranque sin el archivo privado de JWT. |
| 11. Migraciones pendientes | La base vacía fue reconocida como compatible con pendientes; la aplicación no arrancó. |
| 12. Reinicio normal | Tras reiniciar supervisor y contenedor, coincidieron inventario y huella de cuentas; se conservó el administrador sintético único. |
| 13. Restauración | Se rechazaron SHA-256 erróneo y destino no vacío. El respaldo cifrado AES-256 se restauró en una base desechable distinta y conservó inventario y arranque. |
| 14. Loopback y CORS | PostgreSQL, NestJS y Vite estuvieron en loopback en puertos alternativos. Se verificaron los dos orígenes CORS del perfil y la URL de API incorporada al build. |

También pasaron los dos `npm ci` desde una caché inicialmente vacía con acceso al registro, y ambas compilaciones. Se ensayó la ausencia de checkout y de destinos Docker dentro de esta instancia; no se recreó Codex Cloud por completo.

## Orden de carga y pruebas automatizadas de HOST

En la versión fijada de `@nestjs/config`, la importación estática de `AppModule` desde `main.ts` evalúa `ConfigModule.forRoot()` antes de ejecutar `bootstrap()`. `forRoot()` lee el `.env` del directorio de trabajo, combina el entorno explícito y asigna las variables validadas a `process.env` **antes de su primer await**. Por eso `bootstrap()` ya puede leer y validar `HOST` antes de crear NestJS. La prueba de `.env` inicia el binario sin `HOST` heredado y comprueba que abre el socket IPv4 configurado en el archivo. No fue necesario alterar el orden de arranque.

Desde la raíz, `npm --prefix backend run test:e2e:host` compila NestJS y ejecuta 13 casos con PostgreSQL 17.12 desechable. Usa Bash, Docker local, OpenSSL y un binario Linux de Node compatible con la imagen fijada de PostgreSQL. Docker usa `--network none`, sin publicar puertos. Las bases cambiadas o pendientes viven en ese mismo contenedor de ensayo.

## Verificación de la Fase 8.3.1

- Se ejecutó NestJS compilado con PostgreSQL 17.12 desechable dentro de Docker con red externa deshabilitada. Se verificaron sockets para `127.0.0.1` y `::1`, y se comprobó la lectura de `HOST` desde `.env`. Los tres valores inválidos ensayados (vacío, nombre DNS e IP mal formada) terminaron con código 1 sin abrir el puerto.
- Con `HOST` omitida, el candidato y el SHA anterior abrieron el mismo socket predeterminado. Ambos respondieron HTTP 401 sin sesión. El retorno conservó el inventario sintético y el prechequeo confirmó la compatibilidad del esquema.
- Con IPv4 loopback, el preflight autorizó los dos orígenes del perfil alternativo. Un origen ajeno no obtuvo la cabecera de autorización. Se ensayó también el supervisor anterior completo sobre otro PostgreSQL desechable: tres sockets en loopback, CORS correcto, frontend HTTP 200 y API HTTP 401.
- Pasaron 114 pruebas unitarias, 57 de integración existentes, 13 pruebas automatizadas de HOST, ambas compilaciones, TypeScript y ESLint de ambos componentes. El perfil y los scripts propuestos se cotejaron y aprobaron la comprobación de sintaxis Bash. El arranque nativo se ensayó sobre el candidato compilado. La ejecución de toda la propuesta con su manifiesto y el futuro SHA aprobado queda pendiente, porque el checkout de trabajo deliberadamente conserva cambios sin commit.

## Ensayo de los controles finales en PostgreSQL desechable

- Se alteró un archivo instalado de `pg` después de preparar el checkout. El manifiesto rechazó el árbol modificado y volvió a validarlo después de reponer el archivo original.
- Se pausó una primera operación justo después de verificar el manifiesto. Una segunda recibió el rechazo por bloqueo, y el esquema siguió vacío hasta reanudar la primera. La primera completó después sus cuatro migraciones.
- Se rechazaron un archivo de identidad ausente y un identificador ajeno aunque ambas conexiones alcanzaban la misma instancia. Al registrar la identidad de ensayo, el arranque llegó al prechequeo y este rechazó las migraciones pendientes del entorno sintético.
- Se rechazaron un SHA-256 incorrecto, un fallo de GPG, un archivo descifrado que `pg_restore` no podía interpretar y un destino no vacío. Cambiar el archivo externo después de verificarlo no cambió la restauración: se usó la copia bajo custodia. Las etapas fallidas dejaron vacío el destino desechable.

[Índice del proyecto](../README.md)
